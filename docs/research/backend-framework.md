# Backend framework and runtime architecture

## Decision

Use **Go with the standard `net/http` stack**, not NestJS, for the Home Drive
backend. Deploy one stateless API process (one container, one replica) behind
Traefik. It connects over Dokploy's private network to PostgreSQL for metadata
and to the separately managed MinIO service for object bytes.

This is a constraint-driven choice, not a claim that NestJS cannot implement the
product. The developer's NestJS experience gives NestJS a real initial-delivery
advantage, and both ecosystems have official MinIO clients and mature PostgreSQL
options. Go wins because the 3 GB host needs predictable headroom and Home
Drive's defining path is long-lived, proxied I/O rather than framework-heavy
business logic.

## Why

### Transfer memory is bounded by the implementation, not the file size

MinIO stays private, so a remote browser cannot upload directly to a presigned
MinIO URL. Home Drive must proxy bytes (even if Traefik exposes it under the
Home Drive hostname). Implement resumable upload as application-managed S3
multipart upload:

1. create an upload record in PostgreSQL and initiate MinIO multipart upload;
2. accept one known-size browser chunk per request;
3. pass the request body directly to `minio.Core.PutObjectPart`;
4. persist the returned part number/ETag; and
5. complete or abort the multipart upload explicitly.

Go's incoming `Request.Body` is an `io.ReadCloser`; `MultipartReader` exists for
streaming multipart forms, and `MaxBytesReader` can enforce a per-request byte
ceiling. The MinIO Go client accepts an `io.Reader` plus an explicit size for
`PutObjectPart`. Thus a 10 GB file does **not** imply a 10 GB application
allocation. Use fixed-size chunks (initially 16 MiB), known `Content-Length`, a
global limit of two simultaneous part proxies, and never `io.ReadAll`,
`ParseMultipartForm`, or `PutObject(..., size=-1)`. MinIO explicitly warns that
unknown-size `PutObject` uses substantial memory; its low-level part API avoids
that path. [Go `net/http`](https://pkg.go.dev/net/http), [MinIO Go API](https://pkg.go.dev/github.com/minio/minio-go/v7), [MinIO client API guide](https://github.com/minio/minio-go/blob/master/docs/API.md)

Downloads follow the inverse streaming path: MinIO reader to HTTP response,
with cancellation propagated from the request context. Multipart upload is the
right resumability primitive because failed parts can be retried independently
and the upload can be paused and resumed; incomplete uploads must later be
completed or aborted. [Amazon S3 multipart-upload model](https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html)

NestJS can also keep upload memory bounded, but only if it uses Node streams
with backpressure and avoids buffering. Node documents that stream
`highWaterMark` is a threshold rather than a hard limit, and ignoring
backpressure can drive memory to process failure. Nest's built-in upload module
uses Multer, is not compatible with the Fastify adapter, and its examples permit
`Buffer`-backed files. A safe Nest implementation therefore needs a custom
Fastify/raw-stream path instead of the familiar upload interceptor. Nest does
support streamed responses through `StreamableFile`. [Node streams and backpressure](https://nodejs.org/api/stream.html), [Nest file uploads](https://docs.nestjs.com/techniques/file-upload), [Nest streamed responses](https://docs.nestjs.com/techniques/streaming-files)

### Idle memory and upload-path memory are separate acceptance criteria

No official source provides a universal, production-relevant idle-RSS number
for either stack. RSS depends on application modules, database client, SDKs,
instrumentation, architecture, runtime version, and traffic history. Therefore
do not encode the earlier informal "Go 50 MB / NestJS 250 MB" estimates as
requirements or facts.

Instead, measure the final Linux production image at (a) idle after warm-up and
(b) two concurrent uploads plus one download. Go offers a runtime-wide soft
memory control through `GOMEMLIMIT`; the Go GC guide specifically recommends it
for containers with a fixed memory reservation and advises leaving additional
headroom for memory the runtime does not see. Node's
`--max-old-space-size` limits V8's old-generation heap, not total container RSS.
Docker's hard limit remains the final guard in either design. [Go GC memory limit](https://go.dev/doc/gc-guide#Memory_limit), [Node CLI memory options](https://nodejs.org/dist/latest/docs/api/cli.html#--max-old-space-sizesize-in-mib), [Docker memory constraints](https://docs.docker.com/engine/containers/resource_constraints/)

Initial production envelope, subject to the load test:

- Docker reservation: 128 MiB; hard limit: 384 MiB.
- `GOMEMLIMIT=320MiB` (leaves container headroom outside the Go runtime).
- One replica and one OS process; no cluster mode or background-worker process.
- At most two concurrent upload-part proxies; reject excess parts with a
  retryable response instead of building an unbounded in-process queue.
- Configure header/idle timeouts and per-upload body deadlines, but do not use a
  short whole-request timeout that makes legitimate slow uploads impossible.
- Observe container RSS, OOM/restarts, transfer throughput, and abandoned
  multipart uploads before changing the limits.

The upload acceptance test must prove that peak RSS is approximately stable as
file size grows from 1 GB to 10 GB. If it grows with total file size, the
implementation is buffering and fails regardless of language.

### Ecosystem and productivity

The ecosystem does not force either choice. MinIO publishes both Go and
JavaScript SDKs, including presigned operations. Go's `pgx` is a native
PostgreSQL driver/toolkit and recommends its direct interface for
PostgreSQL-only applications. Nest is database-agnostic and officially supports
drivers and integrations including TypeORM and Prisma. [MinIO Go SDK](https://github.com/minio/minio-go), [MinIO JavaScript SDK](https://github.com/minio/minio-js), [`pgx`](https://pkg.go.dev/github.com/jackc/pgx/v5), [Nest databases](https://docs.nestjs.com/techniques/database)

Use `pgx` directly behind repository interfaces and explicit SQL migrations;
avoid adding an ORM until the metadata model demonstrates that it earns its
runtime and conceptual cost. The Go service builds to an executable, keeping the
runtime container and restart model simple. [Go build](https://go.dev/doc/tutorial/compile-install)

NestJS remains faster for this developer on day one: its module/controller/DI
patterns are already familiar, and its database integrations reduce discovery
work. The cost of choosing Go is a deliberate learning and delivery-speed tax.
Keep the Go design small—one service, standard HTTP, explicit packages, no
microservices—so the operational benefit is not erased by architecture work.

## Invalidation conditions

Reconsider NestJS with Fastify and custom streaming only if one of these becomes
true:

- a production-image benchmark shows NestJS meets the same 384 MiB hard limit
  with safe headroom during the exact concurrent-transfer test;
- Go causes sustained delivery friction after a time-boxed vertical slice
  (login, metadata row, one resumable upload, and one streamed download), rather
  than ordinary initial unfamiliarity;
- the server receives a material RAM upgrade and feature velocity becomes more
  important than minimizing the always-on footprint; or
- Home Drive stops proxying object bytes because the MinIO S3 API is deliberately
  made browser-reachable, making backend upload-path efficiency much less
  important.

Conversely, the proposed Go envelope is invalid if the production load test
cannot keep two upload parts plus one download below the hard limit without GC
thrashing. In that case, first reduce concurrency and inspect buffering; then
increase the container budget or host capacity based on measurements rather
than silently relying on swap.

# Resumable transfer protocol

## Decision

Home Drive should use **application-mediated S3 multipart uploads with 32 MiB
parts** and **authenticated HTTP range downloads**. The browser talks only to
Home Drive at `files.souvanxay.com`; the Go backend authenticates every request
and streams bytes between the request body and private MinIO. MinIO credentials,
its multipart upload ID, and its S3 endpoint never reach the browser.

This deliberately rejects direct S3 presigned URLs for v1. A presigned URL is a
reusable bearer capability until it expires, and direct use would require a
browser-reachable MinIO S3 endpoint. Both properties weaken the already chosen
boundary that only Home Drive is public. Presigned URLs are useful if that
boundary changes later, but they are not necessary to avoid buffering: Go and
the MinIO SDK both support streaming readers.

The protocol supports files well beyond the required 10 GB without loading a
whole file, or even a whole 32 MiB part, into backend memory.

## Why multipart through the backend

MinIO exposes an S3-compatible API with core S3 features, and its Go SDK exposes
the low-level multipart primitives `NewMultipartUpload`, `PutObjectPart`,
`ListObjectParts`, `CompleteMultipartUpload`, and `AbortMultipartUpload`. Its
`PutObjectPart` accepts an `io.Reader` and an exact size, so the backend can pass
the HTTP body through with bounded buffers rather than materializing it
([MinIO overview](https://min.io/docs/minio/linux/index.html),
[minio-go API](https://pkg.go.dev/github.com/minio/minio-go/v7#Core)).

S3 multipart uploads allow independently retriable parts, arbitrary upload
order, and pause/resume. Uploading the same part number again replaces that
part. Completion concatenates the submitted parts by part number. The limits
are 10,000 parts, 5 MiB through 5 GiB per non-final part, and no minimum for the
last part
([multipart behavior](https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html),
[multipart limits](https://docs.aws.amazon.com/AmazonS3/latest/userguide/qfacts.html)).

Use a default part size of 32 MiB. For unusually large files choose:

```text
part_size = max(32 MiB, round_up_to_MiB(ceil(file_size / 10,000)))
```

This yields 320 parts for a 10 GiB file, leaves ample room under the S3 part
limit, keeps retries reasonably small, and stays below Cloudflare's 100 MB
maximum request body on Free and Pro plans. Cloudflare explicitly recommends
splitting larger uploads into smaller requests; Business permits 200 MB and
Enterprise 500+ MB, but Home Drive must target the lowest limit
([Cloudflare upload limits](https://developers.cloudflare.com/cache/concepts/default-cache-behavior/#upload-limits)).
Limit parallelism to three parts per file and a small global per-user limit so a
single browser cannot exhaust connections or saturate this small home server.

## Upload sequence

### 1. Initiate

The browser sends an authenticated `POST /api/uploads` containing the parent
folder ID, display name, byte size, media type, and local fingerprint
(`name`, `size`, `lastModified`, plus hashes of the first and last chunks).

The backend must:

1. authorize write access to the destination and enforce quota and filename
   rules;
2. allocate an opaque, immutable object key unrelated to the user-supplied path
   or filename;
3. create a database file record in `uploading` state and an upload-session
   record bound to the authenticated user and target file;
4. initiate the MinIO multipart upload and store its upload ID **only in the
   server-side record**; and
5. return an opaque application upload-session ID, part size, part count, and
   expiry time.

The application ID is not sufficient authorization. Every later operation also
requires the user's secure session cookie, ownership/access checks, and the
normal same-origin CSRF defense. The MinIO bucket remains private and MinIO is
reachable only on the deployment network.

### 2. Upload parts

For each part number `n`, the browser obtains exactly that byte range with
`File.slice(start, end)`. The File API defines `Blob.slice()` as a view over a
consecutive range rather than requiring the whole file to be read
([W3C File API](https://w3c.github.io/FileAPI/#dfn-slice)). It computes a
SHA-256 digest for the part in a Web Worker, then sends:

```http
PUT /api/uploads/{applicationSessionId}/parts/{n}
Content-Length: <exact expected part size>
X-Home-Drive-SHA256: <base64 SHA-256>
```

Web Crypto's `digest()` copies the supplied bytes and is not incremental, which
is another reason to cap parts at 32 MiB and run hashing off the UI thread
([Web Cryptography digest](https://w3c.github.io/webcrypto/#SubtleCrypto-method-digest)).
The backend reauthorizes the session, verifies `n`, `Content-Length`, session
state, and the exact expected size, then streams an `io.LimitedReader` into
MinIO's `PutObjectPart` while hashing the same stream. It must reject an extra
byte as well as a short body. If the digest differs, it does not record the
part; a retry of the same number safely replaces the stored bad part. On
success, it transactionally records part number, size, ETag, and SHA-256 and
returns them to the client.

Use `XMLHttpRequest` for part requests because its upload object exposes
progress events; aggregate progress is confirmed bytes plus current in-flight
`loaded` bytes. The XMLHttpRequest standard defines upload progress events and
their `loaded`/`total` values
([WHATWG XMLHttpRequest](https://xhr.spec.whatwg.org/#the-upload-attribute)).
Retries should use capped exponential backoff with jitter, while authentication,
quota, checksum, and validation failures stop immediately.

### 3. Resume

The browser stores only the application session ID, fingerprint, part size, and
confirmed part numbers in IndexedDB. IndexedDB provides transactional,
origin-scoped persistent records
([IndexedDB](https://www.w3.org/TR/IndexedDB/#introduction)). It must not store
MinIO credentials or an upload ID.

On reconnect or reload it calls `GET /api/uploads/{id}`. The backend compares
its recorded parts with MinIO `ListObjectParts` and returns only reconciled,
confirmed parts. S3 says a parts listing is for verification and that the
application should maintain its own completion list, so the database remains
the completion authority
([S3 multipart listings](https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html#multipart-upload-list-and-abort)).
The browser uploads only missing parts.

A page reload loses the browser's live `File` object. The UI must ask the user
to reselect the local file, verify the saved fingerprint, and refuse to resume
on mismatch. This is honest resumability: network interruption resumes
automatically while the page lives; browser restart resumes after user
reselection. Native filesystem-handle persistence is not a v1 dependency.

### 4. Complete and verify

`POST /api/uploads/{id}/complete` is backend-only orchestration. It must:

1. lock the upload session so part writes and completion cannot race;
2. require consecutive parts `1..N`, exact expected sizes, and recorded
   checksums;
3. send the database's part-number/ETag list to `CompleteMultipartUpload`;
4. parse the SDK result as success rather than trusting an early HTTP 200—the
   S3 API can report a completion error inside a 200 response;
5. `HEAD`/stat the result and require the expected total length; and
6. change the file from `uploading` to `verifying`, never directly to `ready`.

S3 completion requires the ordered part numbers and ETags and warns about the
embedded-error behavior
([CompleteMultipartUpload](https://docs.aws.amazon.com/AmazonS3/latest/API/API_CompleteMultipartUpload.html)).
Do not interpret the final multipart ETag as a whole-file MD5; S3 explicitly
states that it is not necessarily one.

A background verifier then reads the completed object from private MinIO in the
original part ranges, hashes each range, and compares it with the corresponding
ingress SHA-256. In the same ordered pass it computes and stores a whole-object
SHA-256. Only a fully matching object becomes `ready`; a mismatch becomes
`failed` and raises an operator-visible alert. This second local read costs I/O,
but it gives an authoritative storage application evidence that the assembled
object exactly matches every byte accepted from the browser. MinIO/S3 checksum
headers may be enabled as an additional check, but Home Drive must not make its
invariant depend on untested compatibility with a particular MinIO release.

### 5. Cancel and clean up

Cancel first stops/awaits active part requests, then calls
`AbortMultipartUpload`, and finally marks the database records cancelled. S3
notes that in-flight part operations can finish even after an abort, so the
backend must serialize abort against active requests
([abort behavior](https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html)).

Run a daily backend janitor that lists multipart uploads and aborts sessions
idle for seven days, then reconciles orphaned MinIO uploads and database
sessions in both directions. Incomplete parts consume storage until completion
or abort; MinIO documents listing and removing incomplete uploads older than a
chosen duration
([S3 abort guidance](https://docs.aws.amazon.com/AmazonS3/latest/userguide/abort-mpu.html),
[MinIO multipart cleanup](https://docs.min.io/aistor/operations/debugging-and-troubleshooting/#multipart-upload-troubleshooting)).
Do not apply a general object-expiry rule to the data prefix: MinIO warns that
an unversioned bucket's `expire-days` can apply to completed objects as well as
incomplete uploads.

## Download and preview sequence

Use one authenticated route for downloads and previews:

```http
GET /api/files/{fileId}/content
Range: bytes=<start>-<end>   # optional, one range only
```

The backend authorizes the logical file on **every** request, resolves its
opaque MinIO key, and streams `GetObject` to the response. For a valid single
range, pass it to MinIO and return `206 Partial Content`, `Accept-Ranges: bytes`,
the exact `Content-Range`, and `Content-Length`. Return `416` for an invalid
range and reject multipart/multiple ranges in v1 because S3 `GetObject` supports
one range per request. Full downloads return `200` and begin streaming promptly.
RFC 9110 defines `Range`, `Accept-Ranges`, `Content-Range`, 206, and 416; the S3
API documents the same single-range behavior
([RFC 9110 range requests](https://www.rfc-editor.org/rfc/rfc9110.html#name-range-requests),
[S3 GetObject](https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetObject.html)).

Set the stored media type, a safely encoded `Content-Disposition`, a stable file
version validator, `X-Content-Type-Options: nosniff`, and
`Cache-Control: private, no-store`. Range support lets browsers seek in PDFs,
audio, and video and lets a download client retry a missing range rather than
restart a 10 GB response. Cloudflare serves a cached range only when the origin
includes `Content-Length`; private responses should not be edge-cached anyway
([Cloudflare range behavior](https://developers.cloudflare.com/cache/concepts/default-cache-behavior/#client-side-range-requests)).

Cloudflare's default origin proxy read timeout is 125 seconds and its proxy
write timeout is 30 seconds. The backend therefore must start download responses
quickly, stream continuously with backpressure, avoid synchronous preview work
on the content route, and keep completion/verification as separate jobs
([Cloudflare connection limits](https://developers.cloudflare.com/fundamentals/reference/connection-limits/),
[Cloudflare 524](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-524/)).

## Credentials and temporary URLs

- Keep one least-privilege MinIO service identity in backend secret storage. It
  can access only Home Drive's bucket/prefix and never appears in JSON, HTML,
  logs, browser storage, or redirects.
- Application upload IDs are random opaque identifiers but require the logged-in
  session and resource authorization; treat them as references, not bearer
  credentials.
- Do not issue MinIO presigned PUT, multipart, or GET URLs in v1. Official S3
  guidance describes presigned URLs as bearer tokens that can be reused until
  expiry, and MinIO documents direct browser download/upload through such URLs
  ([S3 presigned security](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html#PresignedUrl-UploadObject),
  [MinIO presigned operations](https://docs.min.io/aistor/developers/sdk/go/api/#presigned-operations)).
- If direct S3 transfer is reconsidered later, expose a dedicated S3 API
  hostname—not the MinIO console—and presign each individual `UploadPart` or
  `GetObject` for at most 5–10 minutes with the exact key, method, part number,
  checksum, and content length signed. Keep initiate, list, complete, and abort
  behind Home Drive. That is a future topology change, not an implementation
  shortcut.

## Required acceptance tests

1. Upload and download a 10 GiB sparse/random test file through the Cloudflare
   hostname and verify the stored whole SHA-256.
2. Disconnect during a part, reconnect, and prove only that part is retried.
3. Reload the browser, reselect the same file, and resume; reject a same-name
   file with different size/fingerprint.
4. Retry an already confirmed part and prove idempotent replacement without
   corrupting completion.
5. Alter a byte and a claimed checksum independently and prove both fail before
   `ready`.
6. Race complete, cancel, and active part requests; no object may be both ready
   and cancelled, and no untracked multipart upload may remain.
7. Leave an upload idle beyond seven days and prove the janitor removes its
   MinIO parts and closes its database state.
8. Seek through a large browser-supported video and PDF; verify correct 206/416
   behavior and bounded backend memory.
9. Download through a connection drop using range retry and verify the final
   SHA-256.
10. Confirm browser traffic and logs contain neither MinIO credentials nor its
    internal endpoint/upload ID.

## Consequence for backend choice

This decision strengthens the case for **Go**. Its standard HTTP stack and the
MinIO Go SDK expose the exact streaming `io.Reader`/`io.ReadCloser` primitives
needed here, so bounded-memory transfer behavior is straightforward to test.
The protocol itself remains HTTP/S3 and does not otherwise couple the product to
a particular web framework.

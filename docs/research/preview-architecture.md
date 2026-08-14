# Primary Research Findings: File Preview Architecture (Home Drive v1)

## Executive Summary

Home Drive v1 provides inline preview for supported images, PDFs, text, audio, and browser-supported video formats within a rigid operational constraint: a **384 MiB container hard memory limit** (320 MiB soft limit) on an Ubuntu home server, zero direct browser exposure to private MinIO storage, and no heavy server-side media transcoding (no `ffmpeg` transcoding daemon).

This document establishes the architecture for streaming, thumbnail generation, security sandboxing, content validation, and fallback handling for unsupported or high-risk content.

---

## 1. Direct Streaming & HTTP Byte-Range Handling

### 1.1 Browser Requirements & HTTP Specifications
- **RFC 9110 Section 14 (Range Requests)**: To support media scrubbing, fast-seeking, and progressive rendering, the Go backend must support HTTP range requests (`206 Partial Content`) and declare `Accept-Ranges: bytes`.
- **Browser Playback Behavior (W3C HTML5 Media)**: Modern browsers—specifically Safari on iOS/macOS and Chrome—require `206 Partial Content` when seeking or loading HTML `<video>` and `<audio>` tags. Safari issues initial probe requests (e.g. `Range: bytes=0-1`) and will fail to play media if the backend responds with full content (`200 OK`) instead of partial content (`206 Partial Content`).

### 1.2 Go Backend Proxy Sequence with Private MinIO
The browser never interacts with MinIO directly. All requests pass through the stateless Go API server:

```
[ Browser ]  <--- HTTP Range / Inline --->  [ Go API Backend ]  <--- minio-go GetObject --->  [ Private MinIO ]
```

1. **Client Request Parsing**: The backend extracts request headers: `Range`, `If-Match`, `If-None-Match`, `If-Modified-Since`, and `If-Unmodified-Since`.
2. **MinIO Request Scoping**: The backend uses `minio-go/v7` `GetObjectOptions`. It sets range request parameters using `opts.Set("Range", reqRangeHeader)` to fetch only requested byte offsets from MinIO.
3. **Header Forwarding**: The backend copies object metadata from MinIO's `Stat()` response directly to the client HTTP response:
   - `Content-Type`
   - `Content-Length`
   - `Content-Range` (when 206 status is returned)
   - `Accept-Ranges: bytes`
   - `ETag`
   - `Last-Modified`
4. **Zero-Buffer Streaming**: The payload body is streamed directly from MinIO's `io.Reader` to `http.ResponseWriter` via `io.Copy(w, minioObject)`. Memory consumption remains constant ($O(1)$) regardless of file size.

---

## 2. Thumbnail & Derivative Generation Strategy

### 2.1 Eager vs. Lazy Generation under Memory Bounds
- **Constraint**: On a 384 MiB container limit, lazy generation (generating thumbnails on-the-fly during directory list preview requests) creates concurrency spikes when users view image-heavy folders, leading to OOM crashes.
- **Decision**: **Eager Generation** via an asynchronous, single-worker bounded queue (goroutine channel with capacity limit, maximum 1–2 concurrent tasks). Thumbnail extraction occurs in the background immediately after file publication.

### 2.2 Memory-Safe Image Decoding
- **Decompression Bomb Protection**: Raw image decoders allocate pixel memory based on image dimensions ($W \times H \times 4$ bytes for RGBA). Decoding an uncompressed $10,000 \times 10,000$ image consumes ~400 MiB RAM, instantly exceeding the container limit.
- **Safety Protocol**:
  1. Read image metadata header only using Go's `image.DecodeConfig(reader)`.
  2. Compute estimated uncompressed memory allocation: $M = Width \times Height \times 4$.
  3. **Safety Ceiling**: Rejection threshold set at **50 MiB uncompressed size** (approx. 12.5 Megapixels or 3500x3500). If $M > 50\text{ MiB}$, bypass thumbnail creation; the UI will use a generic format icon and rely on full preview on demand.
  4. For safe images, downscale using memory-efficient resizing (`golang.org/x/image/draw` or `disintegration/imaging`) to a max dimension of $512\times 512$ WebP (`thumb_512.webp`).

### 2.3 Storage and Metadata
- Derivatives are stored in private MinIO under dedicated derivative keys: `derivatives/<file_uuid>/thumb_512.webp`.
- PostgreSQL tracks derivative existence in the file metadata record (`has_thumbnail BOOLEAN DEFAULT FALSE`), avoiding extra MinIO `StatObject` lookups during directory list queries.

### 2.4 Video Poster Handling
- Server-side ffmpeg transcoding and thumbnail generation are excluded from v1.
- Video previews rely on browser native keyframe rendering: HTML5 `<video preload="metadata">`. The browser fetches the first video segment via HTTP Range requests and renders the initial frame as the poster.

---

## 3. Security, Content-Type Enforcement & Security Headers

### 3.1 Content-Type Verification & Sniffing Protection
- Do not rely on client-supplied file extensions or MIME strings.
- Inspect the first 512 bytes of the payload with `http.DetectContentType(headBytes)` combined with an allowed MIME whitelist.
- Enforce `X-Content-Type-Options: nosniff` on all file preview and download responses to prevent browser MIME-sniffing exploits.

### 3.2 Content-Disposition Policy
- **Previewable Formats**: `Content-Disposition: inline; filename="filename.ext"`
- **Executable / Unsupported / High-Risk Formats**: `Content-Disposition: attachment; filename="filename.ext"`

### 3.3 Security Headers & Sandboxing
To mitigate XSS, drive-by downloads, and malicious script execution in uploaded files (e.g. PDFs, HTML):
- **Content-Security-Policy (CSP)**: Injected on all inline preview endpoints:
  ```http
  Content-Security-Policy: default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox allow-same-origin;
  ```
- **SVG Handling**: SVGs are XML documents capable of executing inline `<script>` tags. 
  - **Decision**: SVGs must never be served as standalone top-level html/xml documents without strict CSP. In the Next.js frontend, SVGs are loaded exclusively inside standard HTML `<img>` elements (where browser security engines disable script execution), or served as `Content-Disposition: attachment`.

### 3.4 Text Preview Constraints & UTF-8 Validation
- Inline text previews (code, plain text, logs, markdown) are capped at a maximum of **2 MiB**.
- The backend validates character encoding using `unicode/utf8.Valid(buffer)`. If text contains invalid UTF-8 bytes or null bytes (`0x00`), it is classified as binary data and falls back to download-only.

### 3.5 Native Browser Media Compatibility Matrix
| Format Category | Supported MIME Types | Server Handling |
| :--- | :--- | :--- |
| **Images** | `image/jpeg`, `image/png`, `image/webp`, `image/gif`, `image/svg+xml` | Inline view + WebP Eager Thumbnail |
| **PDF** | `application/pdf` | Inline view (`Content-Disposition: inline` + Sandbox CSP) |
| **Text** | `text/plain`, `text/markdown`, `text/csv`, `application/json`, `text/html` (sandboxed) | Inline view up to 2 MiB after UTF-8 check |
| **Audio** | `audio/mpeg` (MP3), `audio/wav`, `audio/aac`, `audio/flac`, `audio/ogg` | HTTP Range Streaming (`206 Partial Content`) |
| **Video** | `video/mp4` (H.264/AAC), `video/webm` (VP8/VP9/Opus), `video/ogg` | HTTP Range Streaming (`206 Partial Content`) |

---

## 4. Fallback Architecture for Unsupported Content

When a file format is not supported for inline preview (e.g. `.docx`, `.xlsx`, `.zip`, `.exe`, `.mkv` with unsupported codecs) or fails size/safety checks (e.g. text file > 2 MiB, uncompressed image > 50 MiB):

1. The preview API endpoint detects the fallback state and returns a structured JSON response (`application/json`):
```json
{
  "status": "unsupported",
  "file_id": "8f3a1c92-4b2e-412d-9f0a-1123456789ab",
  "name": "project_archive.zip",
  "mime": "application/zip",
  "size": 154820930,
  "extension": ".zip",
  "reason": "Inline preview is not supported for this file format.",
  "download_url": "/api/v1/files/download/8f3a1c92-4b2e-412d-9f0a-1123456789ab"
}
```
2. The Next.js frontend renders a stylized "No Preview Available" metadata card showing the file extension icon, size, MIME type, and a prominent "Download File" button.

---

## Acceptance Criteria

1. **Range Support**: Seeking in HTML5 `<video>` and `<audio>` elements functions correctly across Chrome and iOS/macOS Safari with HTTP `206 Partial Content` responses.
2. **Memory Safety**: Image thumbnail worker pool uses `image.DecodeConfig` to reject uncompressed image allocations > 50 MiB, keeping total backend memory consumption below the 384 MiB container hard limit.
3. **Security Headers**: All inline previews return `X-Content-Type-Options: nosniff` and restrictive `Content-Security-Policy` sandbox headers.
4. **Fallback Handling**: Non-previewable files return JSON metadata + download URL without failing or logging server errors.

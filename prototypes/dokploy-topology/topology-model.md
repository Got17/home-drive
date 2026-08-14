# Home Drive — Dokploy Topology & Resource Allocation Model

## Host Constraints & Baseline Budget

- **Host Hardware**: Ubuntu Home Server (3 GB usable RAM = 3,072 MiB, 512 GB NVMe storage).
- **System Reserved Memory (OS + Docker + Dokploy + Traefik + Cloudflared)**: ~768 MiB.
- **Usable Home Drive Application RAM Pool**: ~2,304 MiB.

---

## Container Resource Limits & Allocation Breakdown

| Service | Role | CPU Limit | Memory Limit (Hard) | Memory Reservation | Memory Tuning / Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`frontend`** | Next.js Standalone UI | 0.75 cores | 512 MiB | 128 MiB | Node.js standalone server (~80 MiB idle, ~250 MiB peak rendering) |
| **`backend`** | Go stateless API | 1.0 cores | 384 MiB | 96 MiB | `GOMEMLIMIT=320MiB`, `GOMAXPROCS=2`, zero-buffer HTTP range streaming |
| **`postgres`** | Metadata DB | 0.75 cores | 384 MiB | 128 MiB | `shared_buffers=64MB`, `work_mem=4MB`, `max_connections=25` |
| **`minio`** | Object Storage | 1.0 cores | 512 MiB | 192 MiB | Private internal network only; ~160 MiB idle, ~350 MiB peak chunk proxy |
| **TOTALS** | **App Stack Container Limits** | **3.0 cores max** | **1,843.2 MiB** | **544 MiB** | **Leaves ~460.8 MiB operating headroom in App RAM pool** |

---

## Exposure & Network Boundaries

```
[ Internet Client ]
       │  (HTTPS / Cloudflare Tunnel)
       ▼
 [ Cloudflared / Traefik (Dokploy) ]
       │
       ├──── Host: drive.home.example.com ────> [ homedrive-frontend ] (Port 3000)
       │
       └──── Path: /api/* ────────────────────> [ homedrive-backend ]  (Port 8080)
                                                        │
                                      ┌─────────────────┴─────────────────┐
                                      │ Private Docker Net (internal:true)│
                                      ▼                                   ▼
                             [ homedrive-postgres ]              [ homedrive-minio ]
                              (5432 - NO PUBLIC EXPOSURE)       (9000/9001 - NO PUBLIC EXPOSURE)
```

1. **Publicly Exposed Services**:
   - `frontend` (Next.js): Exposed via Traefik router on `drive.home.example.com`.
   - `backend` (Go API): Exposed via Traefik router on `drive.home.example.com/api/*` (or proxied via Next.js routes).

2. **Strictly Private Services (Zero External Access)**:
   - `postgres`: Internal bridge network only (`internal-net`). Port 5432 is NOT bound to host interface or Traefik.
   - `minio`: Internal bridge network only (`internal-net`). Ports 9000 (S3 API) and 9001 (Console) are NOT bound to host interface or Traefik. The browser NEVER receives MinIO credentials or endpoints.

---

## Health Checks & Restart Behavior

- **Restart Policy**: `restart: unless-stopped` across all 4 containers.
- **Health Checks**:
  - `postgres`: `pg_isready -U homedrive` (10s interval)
  - `minio`: `mc ready local` (15s interval)
  - `backend`: `curl -f http://localhost:8080/health` (10s interval)
  - `frontend`: Node HTTP check on `/api/health` (15s interval)

# Home Drive — Dokploy Topology & Resource Allocation Model (Empirical Server Grounded)

## Host System Baseline (Observed from Server `free -h` and `docker ps`)

- **Host Hardware**: Ubuntu Home Server (3.0 GiB total RAM, 3.3 GiB Swap, 512 GB NVMe storage).
- **Current Running Services (Dokploy Infrastructure)**:
  1. `dokploy-traefik` (`traefik:v3.6.7`) — Ports 80, 443
  2. `dokploy.1...` (`dokploy/dokploy:v0.29.14`) — Host Port 3000
  3. `dokploy-postgres.1...` (`postgres:16`) — Internal DB for Dokploy
  4. `selfhost-miniostorage-...` (`minio/minio:latest`) — Independent MinIO storage container
- **Observed Memory Footprint**:
  - Used Memory: **1.6 GiB**
  - Buffers / Cache: **1.1 GiB**
  - Available Memory for Home Drive App Stack: **~1.3 GiB (1,330 MiB)**

---

## Container Resource Limits & Allocation Breakdown

To fit safely within the **1.3 GiB available RAM headroom** while preserving a ~300 MiB safety buffer for kernel cache and peak spikes:

| Service | Role | Memory Limit (Hard) | Memory Limit (Soft / Tuned) | Memory Reservation | Host / Port Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`homedrive-frontend`** | Next.js Standalone UI | 384 MiB | — | 128 MiB | Traefik routes domain to internal container port 3000 (no host port 3000 binding to avoid collision with Dokploy UI) |
| **`homedrive-backend`** | Go stateless API | 384 MiB | `GOMEMLIMIT=320MiB` | 96 MiB | Interacts with MinIO and Postgres over private Docker bridge |
| **`homedrive-postgres`** | Metadata DB | 256 MiB | `shared_buffers=48MB`, `max_connections=20` | 96 MiB | Isolated metadata DB container for Home Drive app |
| **`minio`** (Existing) | Object Storage | ~(Existing ~200M) | — | — | External Dokploy managed service; remove public host port bindings (9000/9001) or bind to `127.0.0.1` |
| **TOTAL APP LIMITS** | **Home Drive Stack** | **1,024 MiB** | — | **320 MiB** | **Leaves ~300 MiB headroom within 1.3 GiB available memory** |

---

## Exposure & Exposure Boundaries

```
[ Cloudflare Tunnel / Public Internet ]
                 │
                 ▼
     [ dokploy-traefik (Ports 80/443) ]
                 │
                 ├───── drive.home.example.com ──────> [ homedrive-frontend ] (Container port 3000)
                 │
                 └───── /api/* ──────────────────────> [ homedrive-backend ]  (Container port 8080)
                                                              │
                                            ┌─────────────────┴─────────────────┐
                                            │ Private Dokploy Bridge Network    │
                                            ▼                                   ▼
                               [ homedrive-postgres ]                  [ minio (Existing) ]
                               (Port 5432 - NO PUBLIC EXPOSURE)        (Port 9000 - NO PUBLIC EXPOSURE)
```

1. **Public Exposure (Traefik + Cloudflare Tunnel)**:
   - `homedrive-frontend`: `drive.home.example.com`
   - `homedrive-backend`: `drive.home.example.com/api/*`

2. **Strictly Private Infrastructure (No Host or Public Port Bindings)**:
   - `homedrive-postgres`: Port 5432 accessible ONLY within internal docker network.
   - `minio`: S3 API (9000) and Console (9001) unexposed from public internet / Cloudflare; accessible only by `homedrive-backend` via docker network or localhost loopback.

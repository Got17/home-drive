# Owner bootstrap via network-guarded API endpoint

## Status

Accepted

## Context

The Household Owner must be created exactly once before Home Drive accepts any requests. At that moment no authentication exists — the system has no users — so the bootstrap mechanism must be self-protecting without relying on the auth stack it is about to create.

A CLI command was considered but rejected in favour of an API endpoint so that the bootstrap can be triggered from any device on the home network (e.g., a laptop) rather than requiring a shell session directly on the server.

## Decision

Bootstrap is performed by calling `POST /bootstrap` with the Owner's Google email in the request body. The endpoint enforces two independent guards:

1. **Network guard** — the TCP source IP must fall within the subnet of the server's own network interface (auto-detected on startup). Request headers (`X-Forwarded-For`, etc.) are ignored for this endpoint.
2. **One-time token guard** — when the server starts and finds no Owner in the database, it generates a random 32-byte hex token and prints it to stdout. The token must be supplied as a `Bearer` header and is invalidated immediately on the first successful bootstrap. A server restart before bootstrap generates a fresh token.

All endpoints except `POST /bootstrap` and `GET /health` return **503 Service Unavailable** until an Owner exists. `GET /health` always accepts connections and returns `{ "status": "not_ready", "reason": "no_owner" }` with HTTP 503 pre-bootstrap.

Idempotency is enforced at two levels: an application-level 409 check (readable error) and a partial unique index on `members WHERE role = 'owner'` (DB-level invariant).

The Household Owner is stored as a `members` row with `role = 'owner'` — no separate table. An `owner_bootstrapped` Security History event is emitted on success.

Recovery from a mistyped email requires wiping the Owner row directly in the database and restarting the server; there is no API recovery path.

## Consequences

- Any device on the home LAN can trigger bootstrap, which is the intended UX for a household server.
- The two-layer guard (subnet + token) means a LAN attacker who cannot read the server's stdout cannot bootstrap, even from the same network.
- Operators must know to check server logs for the setup token; this must be documented clearly.
- If the server sits behind a reverse proxy, the proxy must not be running during bootstrap (or the proxy's loopback address must be within the server subnet), since TCP source IP is used, not forwarded headers.
- No time-based token expiry: the token lives until used or the server restarts. Acceptable for a one-time provisioning step.

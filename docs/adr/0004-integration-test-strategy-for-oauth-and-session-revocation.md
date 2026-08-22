# Integration Test Strategy for OAuth-Dependent and Session-Revocation Flows

## Status

Accepted

## Context

Home Drive's identity, admission, recovery, suspension, and security history flows rely on Google OAuth ID tokens, 7-day invitation TTLs, 15-minute rebind tickets, single-use recovery codes, and immediate session revocation. To keep integration tests fast, reliable, deterministic, and runnable in isolated CI environments without live Google API keys or internet access, a clear testing strategy is required.

## Decision

1. **OAuth & ID Token Verification (`IDTokenVerifier`)**:
   - Application code consumes an `IDTokenVerifier` interface.
   - In production, `GoogleIDTokenVerifier` fetches and caches Google's public OIDC certs (`https://www.googleapis.com/oauth2/v3/certs`).
   - In integration tests, `FakeIDTokenVerifier` validates locally signed test JWTs (signed via a local test RSA key) containing mock `email` and `sub` claims. No network requests to Google are made during test execution.

2. **TTL Expiration Fast-Forwarding**:
   - Time checks use an injectable `Clock` interface (`Now() time.Time`).
   - Integration tests simulate invitation expiration (7 days) or rebind ticket expiration (15 mins) by advancing the test clock or setting past timestamps directly in PostgreSQL via test fixtures.

3. **Recovery Code Invalidation & Auto-Rotation Testing**:
   - Test fixtures seed a Member row with a known recovery code hash (e.g., hash of `ABCD-EFGH-JKMN-PQRT`).
   - Tests execute `POST /rebind/recovery-code` with the code, verify HTTP 200 OK and auto-rotated new code in response, and then re-execute with the old code to assert HTTP 401/403 `INVALID_RECOVERY_CODE`.

4. **Session Revocation Verification**:
   - Session revocation (upon suspension or identity rebinding) is verified via **black-box HTTP requests**.
   - Tests acquire a valid session cookie/token, execute `POST /members/{id}/suspend` or `POST /rebind/recovery-code`, and then issue a subsequent request using the old session token, asserting HTTP `403 MEMBER_SUSPENDED` or HTTP `401 Unauthorized`.

5. **CI Hermeticity**:
   - 100% of integration tests execute hermetically inside CI containers against a local PostgreSQL database with zero external internet dependencies or API secrets.

## Consequences

- Tests execute in seconds without flakiness or rate limits.
- CI pipeline requires no secret Google credentials.
- Security-critical invariants (session revocation, single-use recovery code, email binding) are verified end-to-end via standard HTTP endpoints.

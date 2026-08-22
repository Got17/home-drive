# Security History Data Model, Privacy Boundary, and Access Control

## Status

Accepted

## Context

Security History provides an audit trail of identity, membership, recovery, session revocation, and deletion events within Home Drive. Because Home Drive hosts personal files and supports any number of household Members without a fixed cap, Security History must strictly decouple security auditing from private file browsing while maintaining transparency for all Members.

## Decision

1. **Schema & Table Structure**:
   `security_history` is stored in a single table:
   - `id` (BIGINT / UUID Primary Key)
   - `event_type` (VARCHAR / ENUM)
   - `actor_member_id` (UUID, nullable for unauthenticated bootstrap / background system tasks)
   - `target_member_id` (UUID, nullable when no target Member applies)
   - `created_at` (TIMESTAMPTZ, default `NOW()`)
   - `ip_address` (INET / VARCHAR, nullable)
   - `user_agent` (TEXT, nullable)
   - `details` (JSONB, event-specific contextual key-values)

2. **Event Types**:
   The table records exactly 15 canonical event types:
   - `owner_bootstrapped`
   - `invitation_created`
   - `invitation_redeemed`
   - `invitation_cancelled`
   - `invitation_expired`
   - `invitation_failed`
   - `recovery_code_generated`
   - `recovery_code_failed`
   - `member_rebound_via_recovery_code`
   - `member_rebound_via_owner`
   - `member_suspended`
   - `member_reactivated`
   - `member_removed`
   - `session_revoked`
   - `permanent_deletion_executed`

3. **Privacy Boundary**:
   - Zero File titles, Folder names, path strings, or search terms are ever recorded in `security_history` or its `details` JSONB payload.
   - Deletion events (`permanent_deletion_executed`) only record aggregate numerical metrics (e.g., `{"deleted_files_count": N, "deleted_bytes": M}`).

4. **Access Control & Multi-Member Model**:
   - `GET /api/v1/admin/security-history` is accessible to **all active household Members** (both Owners and regular Members).
   - There is no hard-coded 2-member limit on who can view or generate history.

5. **Immutability & Retention**:
   - `security_history` is strictly append-only.
   - Removing a Member or sealing a library does not delete historical security events.

6. **Pagination & Query Parameters**:
   - Endpoint supports cursor/limit-offset pagination (`limit` default 50, max 100) sorted by `created_at DESC`.
   - Supports filtering by `event_type`, `since`, and `until`.

## Consequences

- Auditing is completely isolated from private file names and folder structures.
- All household Members have full visibility into identity and administrative actions.
- Performance remains predictable via indexing on `(created_at, event_type, target_member_id)`.

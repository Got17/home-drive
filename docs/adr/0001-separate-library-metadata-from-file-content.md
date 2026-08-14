# Separate Library metadata from File Content

Home Drive will treat PostgreSQL as authoritative for Library Item identity, hierarchy, authorization, lifecycle, and visibility, while MinIO stores physically independent File Content under opaque, immutable keys. A completed File is healthy only when its committed metadata and verified MinIO content both exist; rename, move, recycling, and restoration change metadata only, while copy creates new identities and new File Content.

Because PostgreSQL and MinIO cannot participate in one atomic transaction, Uploads, Copy Operations, Permanent Deletion, and reconciliation are durable workflows recorded in PostgreSQL. They publish results only after verification, retry idempotently after interruption, and conservatively preserve metadata whenever content is missing or corrupt.

This favors clear authorization boundaries, recoverability, and deletion semantics over content deduplication or path-shaped MinIO keys. It costs additional storage for copies and requires background reconciliation, but prevents MinIO prefixes or shared objects from becoming a second domain hierarchy.

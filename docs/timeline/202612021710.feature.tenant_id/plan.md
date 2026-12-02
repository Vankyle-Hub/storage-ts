# Plan

1. `core`: `tenantId` on models, schemas, store inputs, service requests and `ObjectKeyPolicyInput`; key policy; service forwarding, inheritance and the mismatch check.
2. `kysely`: table types, row mappers, stores; migration `0003_tenant_id` for postgres, mysql and sqlite; registration; SQL fixtures.
3. `azure`: Cosmos docs, mappers, stores.
4. Tests for each of the above.
5. Docs and changelog.

Pitfalls:

- The mismatch check must run before the provider call that completes the upload, or a refused request would leave a completed object behind an open session.
- `tenantId: ""` is not "absent" in the store (`?? null` keeps it) but the key policy skips empty segments, as it does for `ownerId`. Keep that symmetric with `ownerId` rather than inventing new rules.
- MySQL: `alter table` must not reintroduce a non-binary collation; a column without explicit charset inherits the table default (`utf8mb4_bin`).
- SQLite `alter table ... add column` takes one column per statement.

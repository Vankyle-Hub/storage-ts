# Notes

Outcome: completed. Files and upload sessions carry an optional `tenantId`; the default object key places it before the owner; migration `0003_tenant_id` adds the column on every database type; the Cosmos stores carry the field.

## Decisions

- **The tenant cannot change at completion.** Issue #72 asked for the same treatment as `ownerId`, which may be overridden by `createFile.ownerId`. For the tenant that would let a file sit under another tenant's object key, so a differing `createFile.tenantId` is refused with `ValidationError` (`field: "tenantId"`). The check runs right after the session state checks, before the provider completes the upload, so a refused request leaves no completed object behind an open session. Loosening this later is compatible; tightening it would not have been.
- **MySQL and Cosmos included.** The issue named Postgres and SQLite only; `docs/migrations.md` requires the same keys on every database type, and the Cosmos mapper follows the domain model.
- **MySQL DDL written with `sql`, not the schema builder,** so the column carries no charset of its own (inherits `utf8mb4_bin`) and the index can use the 191-character prefixes of `idx_files_owner`.
- **Stores always write `tenant_id`.** Writing it only when given would let a skipped migration go unnoticed until the first tenant upload. The changelog and `docs/migrations.md` say to run 0003 before deploying.
- **`tenantId` without `ownerId`** yields `<prefix>/<tenantId>/<id>`, indistinguishable by shape from an owner-only key. Documented rather than encoded (e.g. with a marker segment), which would have changed keys for existing owner-only callers or added policy the library otherwise leaves to applications.
- **Release:** all packages are versioned together, so the next minor applies to all six, not the four named in the issue. Versions are bumped in the release PR; the changelog entry is under "Unreleased".

## Verification

- `pnpm build`, `pnpm typecheck`, `pnpm exec vitest run` (23 files, 350 tests).
- SQLite (`node:sqlite`, Node 26.13.1): round trip of `tenantId` through a session and its file; 0003 applied on top of 0002 with an existing row (reads back `tenantId: undefined`); `migrateDown` drops the index and columns.
- PostgreSQL 17 in a throwaway Docker container, with SQL from `generateAllMigrationSql("postgres")`: 0001 + 0002 applied, a row inserted, 0003 applied; the old row has `tenant_id` NULL, new rows store it, both columns are `varchar(255)` nullable, and a `tenant_id` + `owner_id` lookup uses `idx_files_tenant_owner`.
- Not verified: MySQL against a real server (no image available locally); the generated MySQL SQL is pinned by fixture and the write path by the mocked dialect test.

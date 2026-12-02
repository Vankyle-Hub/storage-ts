# Spec — optional tenantId next to ownerId

Issue: #72.

## Intent

An application that partitions its data by tenant (organization) as well as by user has nowhere to record the tenant of a file or an upload session. `ownerId` is the only ownership field, and every workaround loses something: packing `<tenant>/<user>` into `ownerId` breaks the application's foreign key to its user table, a side table splits the ownership of one file across two places and leaves the tenant out of the object key, and `metadata` is untyped text.

`tenantId` is an optional second ownership field with the same treatment as `ownerId`: stored on files and upload sessions, accepted by the service requests, and placed in the default object key. The library treats it as an opaque string and adds no foreign keys.

## Contract

### Domain models and schemas (`@vankyle/storage-core`)

`File`, `UploadSession`, `fileSchema` and `uploadSessionSchema` get:

```typescript
readonly tenantId?: string | undefined;   // z.string().optional()
```

### Metadata store ports

`CreateFileInput` and `CreateUploadSessionInput` get `tenantId?: string | undefined`. Stores persist it and return it on every read. `UpdateFileInput` and `UpdateUploadSessionInput` do not get it: like `ownerId`, the tenant is fixed at creation.

Custom `IFileStore` / `IUploadSessionStore` implementations keep compiling; one that ignores the new field silently drops it.

### Service requests

```typescript
interface CreateUploadSessionRequest {
  // ...existing fields
  readonly tenantId?: string | undefined;
}

interface CompleteUploadSessionRequest {
  readonly createFile?: {
    // ...existing fields
    readonly tenantId?: string | undefined;
  } | undefined;
}
```

- `createUploadSession` passes `tenantId` to the object key policy and stores it on the session.
- `completeUploadSession` with `createFile` stores `createFile.tenantId ?? session.tenantId` on the file.
- **Unlike `ownerId`, the tenant cannot be changed at completion.** The tenant is part of the object key, so a file whose tenant differs from its session's would sit under another tenant's path. When `createFile.tenantId` is given and differs from `session.tenantId` (including a session without a tenant), `completeUploadSession` throws `ValidationError` (`field: "tenantId"`). The check runs with the other request checks, before any provider call or metadata write; the session stays open.

### Object key policy

```typescript
interface ObjectKeyPolicyInput {
  // ...existing fields
  readonly tenantId?: string | undefined;
}
```

`DefaultObjectKeyPolicy` generates `[prefix/][tenantId/][ownerId/]<id>[.ext]`:

| Input | Key |
|---|---|
| neither | `<prefix>/<id><ext>` (unchanged) |
| `ownerId` only | `<prefix>/<ownerId>/<id><ext>` (unchanged) |
| `tenantId` and `ownerId` | `<prefix>/<tenantId>/<ownerId>/<id><ext>` |
| `tenantId` only | `<prefix>/<tenantId>/<id><ext>` |

The last shape cannot be told apart from the `ownerId`-only shape by looking at the key. This is documented; an application that needs the two distinguishable supplies its own `IObjectKeyPolicy`. Ids are inserted verbatim, as `ownerId` is today.

### Database (`@vankyle/storage-kysely`)

Migration `0003_tenant_id`, same key on every database type:

| Database | Statements |
|---|---|
| PostgreSQL | `tenant_id varchar(255)` (nullable) on `upload_sessions` and `files`; index `idx_files_tenant_owner` on `files (tenant_id, owner_id)` |
| SQLite / D1 | `tenant_id text` (nullable) on both tables; same index |
| MySQL | `tenant_id varchar(255)` (nullable, inherits `utf8mb4_bin`) on both tables; index on `files (tenant_id(191), owner_id(191))` — the 191-character prefix of `idx_files_owner`, 1528 bytes in total |

`down` drops the index and both columns. Shipped migrations `0001` and `0002` are unchanged. SQL fixtures pin the new migration for each database type.

The stores always write `tenant_id` (`null` when absent). **Migration `0003` must therefore run before the new version is deployed**, whether or not the application uses `tenantId`.

### Cosmos DB (`@vankyle/storage-azure`)

`FileDoc` and `UploadSessionDoc` get `tenantId?: string`; the stores write it and the mappers read it. No migration: documents without the field read as `tenantId: undefined`.

## Compatibility

- Every new field is optional and the column nullable; callers that never pass `tenantId` get the same keys, rows and responses as in 0.6.x.
- Required database step: run `0003_tenant_id` (see above).

## Definition of done

- Core: schema tests; key policy tests for all four shapes; service tests for forwarding to the key policy and session, inheritance at completion, and the mismatch error.
- Kysely: `tenantId` round-trips through a session and the file created from it in the SQLite integration test; MySQL write path covered by the mocked test; migration applied on top of 0002 on SQLite; fixtures for all three types.
- Azure: Cosmos store/mapper round-trip of `tenantId`.
- Docs: `docs/architecture.md`, `docs/migrations.md`, `docs/getting-started.md`, `packages/core/README.md`, `CHANGELOG.md`.
- Released as the next minor version of all packages (versioned together); the release itself is a separate PR.

## Out of scope

- Queries by tenant (`listFiles` or similar): the library has no list API; applications query the `files` table and the new index serves them.
- Foreign keys or validation of id contents.
- An index on `upload_sessions (tenant_id)`.

import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";
import { sql } from "kysely";
import type { DatabaseType } from "./types";

const TABLES = ["upload_sessions", "files"] as const;

/**
 * Migration 0003 — an optional tenant next to the owner.
 *
 * Adds a nullable `tenant_id` to `upload_sessions` and `files`, and an index
 * on `files (tenant_id, owner_id)` for applications that list a tenant's or
 * a tenant member's files. Existing rows get `NULL`.
 *
 * - **PostgreSQL:** `varchar(255)`, like `owner_id`.
 * - **MySQL:** `varchar(255)`; without an explicit character set the column
 *   inherits the table's `utf8mb4` / `utf8mb4_bin`. The index uses the same
 *   191-character prefixes as `idx_files_owner` (764 bytes per column, 1528
 *   in total).
 * - **SQLite / D1:** `text`. `down` drops the columns, which needs SQLite
 *   3.35 or later (D1 qualifies).
 */
export function createMigration0003(dbType: DatabaseType): Migration {
  return {
    async up(db: Kysely<unknown>): Promise<void> {
      if (dbType === "mysql") {
        for (const table of TABLES) {
          await sql`alter table ${sql.table(table)} add column tenant_id varchar(255)`.execute(db);
        }
        await sql`create index idx_files_tenant_owner on files (tenant_id(191), owner_id(191))`.execute(db);
        return;
      }

      const columnType = dbType === "sqlite" ? "text" : "varchar(255)";
      for (const table of TABLES) {
        await db.schema
          .alterTable(table)
          .addColumn("tenant_id", columnType)
          .execute();
      }
      await db.schema
        .createIndex("idx_files_tenant_owner")
        .on("files")
        .columns(["tenant_id", "owner_id"])
        .execute();
    },

    async down(db: Kysely<unknown>): Promise<void> {
      if (dbType === "mysql") {
        await sql`drop index idx_files_tenant_owner on files`.execute(db);
      } else {
        await db.schema.dropIndex("idx_files_tenant_owner").execute();
      }
      for (const table of TABLES) {
        await db.schema.alterTable(table).dropColumn("tenant_id").execute();
      }
    },
  };
}

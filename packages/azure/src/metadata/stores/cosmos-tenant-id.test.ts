import { describe, it, expect } from "vitest";
import type { Container } from "@azure/cosmos";
import { StorageProvider, UploadMode } from "@vankyle/storage-core";
import { CosmosFileStore } from "@/metadata/stores/cosmos-file-store";
import { CosmosUploadSessionStore } from "@/metadata/stores/cosmos-upload-session-store";

/** Point reads and creates over a Map keyed like Cosmos: (partition key, id). */
function fakeContainer() {
  const docs = new Map<string, { id: string; pk: string }>();
  const container = {
    items: {
      async create(doc: { id: string; pk: string }) {
        // Cosmos returns the stored JSON: undefined properties are dropped.
        const stored = JSON.parse(JSON.stringify(doc)) as { id: string; pk: string };
        docs.set(`${stored.pk}|${stored.id}`, stored);
        return { resource: stored };
      },
    },
    item(id: string, pk: string) {
      return {
        async read() {
          return { resource: docs.get(`${pk}|${id}`) };
        },
      };
    },
  };
  return { container: container as unknown as Container, docs };
}

describe("Cosmos stores tenantId", () => {
  it("writes and reads tenantId on files", async () => {
    const { container, docs } = fakeContainer();
    const store = new CosmosFileStore(container);

    const created = await store.createFile({
      id: "file-1",
      ownerId: "user-1",
      tenantId: "acme",
      displayName: "A",
    });

    expect(created.tenantId).toBe("acme");
    expect(docs.get("file-1|file-1")).toMatchObject({ tenantId: "acme" });
    expect((await store.getFile("file-1"))?.tenantId).toBe("acme");
  });

  it("writes and reads tenantId on upload sessions", async () => {
    const { container } = fakeContainer();
    const store = new CosmosUploadSessionStore(container);

    const created = await store.createSession({
      id: "session-1",
      provider: StorageProvider.AzureBlob,
      bucket: "bucket",
      objectKey: "acme/user-1/key",
      mode: UploadMode.Single,
      tenantId: "acme",
    });

    expect(created.tenantId).toBe("acme");
    expect((await store.getSession("session-1"))?.tenantId).toBe("acme");
  });

  it("reads a document written without tenantId as undefined", async () => {
    const { container, docs } = fakeContainer();
    const store = new CosmosFileStore(container);

    await store.createFile({ id: "file-2", displayName: "B" });

    expect(docs.get("file-2|file-2")).not.toHaveProperty("tenantId");
    expect((await store.getFile("file-2"))?.tenantId).toBeUndefined();
  });
});

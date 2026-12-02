import type { JsonObject } from "@vankyle/storage-shared";
import type { UploadSession } from "@/domain/models/upload-session";
import type { UploadedPart } from "@/domain/models/uploaded-part";
import type { UploadMode, UploadSessionStatus } from "@/domain/enums/upload-status";
import type { StorageProvider } from "@/domain/enums/storage-provider";

export interface CreateUploadSessionInput {
  readonly id: string;
  readonly provider: StorageProvider;
  readonly bucket: string;
  readonly objectKey: string;
  readonly mode: UploadMode;
  readonly fileName?: string | undefined;
  readonly mimeType?: string | undefined;
  readonly expectedSize?: number | undefined;
  readonly expectedSha256?: string | undefined;
  readonly providerUploadId?: string | undefined;
  readonly providerSessionData?: JsonObject | undefined;
  readonly createdBy?: string | undefined;
  readonly ownerId?: string | undefined;
  readonly tenantId?: string | undefined;
  readonly metadata?: JsonObject | undefined;
  readonly expiresAt?: Date | undefined;
}

export interface UpdateUploadSessionInput {
  readonly status?: UploadSessionStatus | undefined;
  readonly providerUploadId?: string | undefined;
  readonly providerSessionData?: JsonObject | undefined;
  readonly completedAt?: Date | undefined;
  readonly abortedAt?: Date | undefined;
}

export interface CreateUploadedPartInput {
  readonly id: string;
  readonly sessionId: string;
  readonly partNumber: number;
  readonly size: number;
  readonly etag?: string | undefined;
  readonly checksumSha256?: string | undefined;
  readonly providerPartId?: string | undefined;
  readonly providerPartData?: JsonObject | undefined;
}

export interface IUploadSessionStore {
  createSession(input: CreateUploadSessionInput): Promise<UploadSession>;
  getSession(id: string): Promise<UploadSession | undefined>;
  updateSession(id: string, input: UpdateUploadSessionInput): Promise<UploadSession>;

  /**
   * Records an uploaded part. If the session already has a part with the
   * same `partNumber`, the new registration replaces it: `size`, `etag`,
   * `checksumSha256`, `providerPartId`, `providerPartData` and `uploadedAt`
   * are overwritten (an omitted optional value clears the old one). Clients
   * re-upload and re-register a failed part routinely, so this must not fail.
   *
   * Returns the part as stored. On replacement its `id` is the store's and
   * need not equal `input.id`.
   */
  addPart(input: CreateUploadedPartInput): Promise<UploadedPart>;
  /** The current registration of a part, if any. */
  getPart(sessionId: string, partNumber: number): Promise<UploadedPart | undefined>;
  /** At most one part per `partNumber`, in ascending `partNumber` order. */
  listParts(sessionId: string): Promise<UploadedPart[]>;
}

export interface CompletedPart {
  partNumber: number;
  etag: string;
}

export interface ObjectHead {
  sizeBytes: number;
  contentType?: string;
  etag?: string;
}

export interface BucketUsage {
  /** Sum of every object's size, in bytes. */
  totalBytes: number;
  objectCount: number;
}

/**
 * The only seam between the app and its object store.
 *
 * Nothing outside `src/storage/` may import `@aws-sdk/*` — an ESLint
 * `no-restricted-imports` rule enforces that rather than trusting discipline
 * (§18). The payoff: every candidate provider in §2.7 except Cloudinary speaks
 * S3, so switching is a second adapter plus an env change.
 */
export interface StorageProvider {
  readonly name: string;

  /**
   * Liveness probe for `/health`. Resolves when the bucket is reachable and the
   * credentials are authorised for it; rejects otherwise.
   *
   * This is deliberately *not* a `head()` on some key. `head()` maps every 404
   * to `null`, and a missing bucket answers 404 too — so probing with it
   * reports a perfectly healthy storage layer when the bucket name is wrong,
   * the key is unauthorised, or nothing has been provisioned at all. A health
   * check that cannot fail is worse than no health check.
   */
  ping(): Promise<void>;

  createMultipart(key: string, contentType: string): Promise<{ uploadId: string }>;

  /**
   * Mints one presigned PUT per requested part, each pinned to an exact byte
   * count. The caller is responsible for refusing part numbers past
   * `partCountFor(declaredSize)` — this method deliberately does not know the
   * video's declared size.
   *
   * **`contentLength` is signed, not advisory** (§2.6.3). Verified against
   * Backblaze B2 on 2026-08-03 with a deliberately oversized body: it answers
   * `403 SignatureDoesNotMatch`, and an undersized one does too. That closes the
   * plan's open question and makes the per-video byte ceiling *exact* rather
   * than exact-plus-one-part — a client cannot push 8 MiB at a part we sized at
   * 12 KiB. S3 famously does not enforce this, so the guarantee is B2's; the
   * part-count ceiling still stands on its own if a future provider ignores it.
   */
  signPartUrls(
    key: string,
    uploadId: string,
    parts: readonly { partNumber: number; contentLength: number }[],
    ttlSec?: number,
  ): Promise<{ partNumber: number; url: string }[]>;

  completeMultipart(key: string, uploadId: string, parts: readonly CompletedPart[]): Promise<void>;

  abortMultipart(key: string, uploadId: string): Promise<void>;

  /** A presigned PUT for a single small object (thumbnail, avatar). */
  signPutUrl(key: string, contentType: string, ttlSec?: number): Promise<string>;

  /** A presigned GET. `<video src>` issues Range requests straight at it (§8.3). */
  signGetUrl(key: string, ttlSec?: number): Promise<string>;

  /**
   * A presigned GET that arrives as a **file** rather than as a page.
   *
   * The difference from `signGetUrl` is one signed response header,
   * `Content-Disposition: attachment`, and it is the whole reason this method
   * exists. An `<a download>` pointing at a presigned URL does nothing useful:
   * the `download` attribute is ignored cross-origin, so the browser follows the
   * link and the viewer lands on a bucket URL playing their video, with the
   * storage host in the address bar. Signing the header instead moves the
   * decision to the response, where no same-origin rule applies — and because
   * the header is part of what is signed, the filename cannot be edited by
   * whoever holds the link.
   *
   * `filename` is used verbatim inside the header, so callers must have
   * sanitised it first (see `downloadFilename`).
   */
  signDownloadUrl(key: string, filename: string, ttlSec?: number): Promise<string>;

  /** Authoritative object size. The byte ledger is only ever written from this. */
  head(key: string): Promise<ObjectHead | null>;

  delete(key: string): Promise<void>;

  /**
   * Full-bucket walk for the nightly reconcile (§2.6.4 step 5).
   *
   * The plan reached for Cloudflare's GraphQL Analytics API here, which does not
   * exist on Backblaze. Summing `ListObjectsV2` is provider-agnostic and needs
   * no extra credential — the trade-off is one Class C transaction per 1000
   * objects, which at our object count is free and irrelevant.
   */
  bucketUsage(): Promise<BucketUsage>;
}

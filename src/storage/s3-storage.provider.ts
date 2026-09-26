import { Injectable, Logger } from '@nestjs/common';
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectVersionsCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type {
  BucketUsage,
  CompletedPart,
  ObjectHead,
  StorageProvider,
  StoredObjectVersion,
} from './storage.port';
import { PART_URL_TTL_SEC, PLAYBACK_URL_TTL_SEC } from './storage.constants';

export interface S3StorageOptions {
  provider: string;
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  forcePathStyle: boolean;
}

/**
 * One adapter for every S3-compatible store. Configured for **Backblaze B2** by
 * default (§2.7): 10 GB always-free, no card required to start, and real
 * platform-enforced daily spend caps that return `403 cap_exceeded` instead of
 * a bill.
 *
 * Two B2-specific details are worth knowing before you touch this file:
 *
 *  1. **Checksums must be `WHEN_REQUIRED`.** Since ~v3.729 the AWS SDK adds
 *     `x-amz-checksum-crc32` to uploads by default. B2 rejects the unexpected
 *     header, and the failure surfaces as an opaque 400 on `UploadPart`, which
 *     is a miserable thing to debug. Both flags below turn that off.
 *  2. **Egress is not free**, unlike R2 — B2 gives 3× average stored bytes per
 *     month. At an 8 GiB budget that is ~24 GB, so playback URLs are minted with
 *     a long TTL and reused rather than re-signed per seek.
 */
@Injectable()
export class S3StorageProvider implements StorageProvider {
  private readonly logger = new Logger(S3StorageProvider.name);
  private readonly client: S3Client;
  private readonly bucket: string;

  readonly name: string;

  constructor(private readonly options: S3StorageOptions) {
    this.name = options.provider;
    this.bucket = options.bucket;
    this.client = new S3Client({
      endpoint: options.endpoint,
      region: options.region,
      forcePathStyle: options.forcePathStyle,
      credentials: {
        accessKeyId: options.accessKeyId,
        secretAccessKey: options.secretAccessKey,
      },
      // See note (1) in the class docblock — non-negotiable for Backblaze B2.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }

  async createMultipart(key: string, contentType: string): Promise<{ uploadId: string }> {
    const result = await this.client.send(
      new CreateMultipartUploadCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
      }),
    );

    if (!result.UploadId) {
      throw new Error(`Storage provider returned no UploadId for ${key}`);
    }
    return { uploadId: result.UploadId };
  }

  async signPartUrls(
    key: string,
    uploadId: string,
    parts: readonly { partNumber: number; contentLength: number }[],
    ttlSec = PART_URL_TTL_SEC,
  ): Promise<{ partNumber: number; url: string }[]> {
    return Promise.all(
      parts.map(async ({ partNumber, contentLength }) => ({
        partNumber,
        url: await getSignedUrl(
          this.client,
          new UploadPartCommand({
            Bucket: this.bucket,
            Key: key,
            UploadId: uploadId,
            PartNumber: partNumber,
            ContentLength: contentLength,
          }),
          {
            expiresIn: ttlSec,
            /**
             * Without this the SDK signs `host` alone and the length rides along
             * unsigned — which is the S3 behaviour §2.6.3 warned about. Naming
             * `content-length` as a signable header is what folds the exact byte
             * count into the signature, and B2 then rejects any body of a
             * different size with `403 SignatureDoesNotMatch`.
             *
             * The browser sets `Content-Length` itself from the Blob it is
             * sending and forbids scripts from overriding it, so this cannot be
             * spoofed from the page that received the URL.
             */
            signableHeaders: new Set(['content-length']),
          },
        ),
      })),
    );
  }

  async completeMultipart(
    key: string,
    uploadId: string,
    parts: readonly CompletedPart[],
  ): Promise<void> {
    await this.client.send(
      new CompleteMultipartUploadCommand({
        Bucket: this.bucket,
        Key: key,
        UploadId: uploadId,
        MultipartUpload: {
          // S3 requires ascending part numbers; the client's ordering is not trusted.
          Parts: [...parts]
            .sort((a, b) => a.partNumber - b.partNumber)
            .map((p) => ({ PartNumber: p.partNumber, ETag: p.etag })),
        },
      }),
    );
  }

  async abortMultipart(key: string, uploadId: string): Promise<void> {
    await this.client.send(
      new AbortMultipartUploadCommand({
        Bucket: this.bucket,
        Key: key,
        UploadId: uploadId,
      }),
    );
  }

  async signPutUrl(
    key: string,
    contentType: string,
    ttlSec = PART_URL_TTL_SEC,
    contentLength?: number,
  ): Promise<string> {
    return getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
        ...(contentLength === undefined ? {} : { ContentLength: contentLength }),
      }),
      {
        expiresIn: ttlSec,
        /**
         * Signed only on the declared-length path, and then both headers
         * together.
         *
         * `content-length` is the ceiling (see the port). `content-type` rides
         * with it because the two are one guarantee: the type is echoed back as a
         * response header on the presigned GET, so leaving it unsigned would let
         * whoever holds the URL store a `text/html` body under a key we minted.
         * The poster-frame path is left exactly as it was verified against the
         * live bucket — its key is server-derived and only its owner can obtain
         * the URL, so there is nothing to buy there and a signature the browser
         * must match exactly to lose.
         */
        ...(contentLength === undefined
          ? {}
          : { signableHeaders: new Set(['content-type', 'content-length']) }),
      },
    );
  }

  async signGetUrl(key: string, ttlSec = PLAYBACK_URL_TTL_SEC): Promise<string> {
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: key }), {
      expiresIn: ttlSec,
    });
  }

  async signDownloadUrl(
    key: string,
    filename: string,
    ttlSec = PLAYBACK_URL_TTL_SEC,
  ): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        // S3's `response-content-disposition` override, which B2 implements.
        ResponseContentDisposition: contentDisposition(filename),
      }),
      { expiresIn: ttlSec },
    );
  }

  /**
   * `HeadBucket`, not `HeadObject` — it is the one call that fails loudly when
   * the bucket is missing or the key is not authorised for it. Costs nothing
   * and transfers nothing.
   */
  async ping(): Promise<void> {
    await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
  }

  async head(key: string): Promise<ObjectHead | null> {
    try {
      const result = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      return {
        sizeBytes: result.ContentLength ?? 0,
        contentType: result.ContentType,
        etag: result.ETag,
      };
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    // A key-only DELETE on B2 creates a marker and leaves billed versions behind.
    // Listing first also makes retries safe after a partial failure.
    for (let attempt = 0; attempt < 3; attempt++) {
      const versions = (await this.listVersions(key)).filter((version) => version.key === key);
      if (versions.length === 0) return;
      for (const version of versions) {
        await this.client.send(
          new DeleteObjectCommand({
            Bucket: this.bucket,
            Key: key,
            VersionId: version.versionId,
          }),
        );
      }
    }
    if ((await this.listVersions(key)).some((version) => version.key === key)) {
      throw new Error(`Object versions remain for ${key}`);
    }
  }

  async bucketUsage(): Promise<BucketUsage> {
    let totalBytes = 0;
    let objectCount = 0;
    for (const version of await this.listVersions('')) {
      if (version.deleteMarker) continue;
      totalBytes += version.sizeBytes;
      objectCount += 1;
    }

    this.logger.debug(`Bucket usage: ${objectCount} objects, ${totalBytes} bytes`);
    return { totalBytes, objectCount };
  }

  async listVersions(prefix: string): Promise<StoredObjectVersion[]> {
    const objects: StoredObjectVersion[] = [];
    let keyMarker: string | undefined;
    let versionIdMarker: string | undefined;
    let truncated = true;

    while (truncated) {
      const page = await this.client.send(
        new ListObjectVersionsCommand({
          Bucket: this.bucket,
          Prefix: prefix,
          KeyMarker: keyMarker,
          VersionIdMarker: versionIdMarker,
          MaxKeys: 1000,
        }),
      );

      for (const object of page.Versions ?? []) {
        if (!object.Key || !object.VersionId)
          throw new Error('Object version is missing its key or ID');
        objects.push({
          key: object.Key,
          versionId: object.VersionId,
          deleteMarker: false,
          sizeBytes: object.Size ?? 0,
          lastModified: object.LastModified ?? null,
        });
      }
      for (const marker of page.DeleteMarkers ?? []) {
        if (!marker.Key || !marker.VersionId)
          throw new Error('Delete marker is missing its key or ID');
        objects.push({
          key: marker.Key,
          versionId: marker.VersionId,
          deleteMarker: true,
          sizeBytes: 0,
          lastModified: marker.LastModified ?? null,
        });
      }
      truncated = page.IsTruncated ?? false;
      if (!truncated) break;
      if (!page.NextKeyMarker)
        throw new Error('Version listing was truncated without a key marker');
      keyMarker = page.NextKeyMarker;
      versionIdMarker = page.NextVersionIdMarker;
    }

    return objects;
  }
}

/**
 * `Content-Disposition` for a filename that may not be ASCII (RFC 6266 §4.1).
 *
 * Both forms, deliberately. `filename=` is a quoted ASCII fallback with every
 * non-ASCII character replaced, because a browser that does not implement the
 * extended form would otherwise be handed bytes it cannot parse; `filename*=`
 * carries the real name percent-encoded, and every current browser prefers it.
 *
 * `encodeURIComponent` leaves `!'()*` alone and RFC 5987's `attr-char` does not
 * include them, so they are encoded by hand afterwards. The caller has already
 * removed quotes and control characters (`downloadFilename`).
 */
function contentDisposition(filename: string): string {
  const ascii = [...filename]
    .map((char) => ((char.codePointAt(0) ?? 0) > 0x7e ? '_' : char))
    .join('');

  const encoded = encodeURIComponent(filename).replace(
    /['()!*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );

  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/**
 * `HeadObject` on a missing key throws rather than returning a falsy result, and
 * the shape differs between providers — B2 answers 404 with an empty body where
 * S3 sets `NotFound`. Check both.
 */
function isNotFound(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const e = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return e.name === 'NotFound' || e.name === 'NoSuchKey' || e.$metadata?.httpStatusCode === 404;
}

import { Injectable, Logger } from '@nestjs/common';
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { BucketUsage, CompletedPart, ObjectHead, StorageProvider } from './storage.port';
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
    partNumbers: readonly number[],
    ttlSec = PART_URL_TTL_SEC,
  ): Promise<{ partNumber: number; url: string }[]> {
    return Promise.all(
      partNumbers.map(async (partNumber) => ({
        partNumber,
        url: await getSignedUrl(
          this.client,
          new UploadPartCommand({
            Bucket: this.bucket,
            Key: key,
            UploadId: uploadId,
            PartNumber: partNumber,
          }),
          { expiresIn: ttlSec },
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

  async signPutUrl(key: string, contentType: string, ttlSec = PART_URL_TTL_SEC): Promise<string> {
    return getSignedUrl(
      this.client,
      new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: contentType }),
      { expiresIn: ttlSec },
    );
  }

  async signGetUrl(key: string, ttlSec = PLAYBACK_URL_TTL_SEC): Promise<string> {
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: key }), {
      expiresIn: ttlSec,
    });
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
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async bucketUsage(): Promise<BucketUsage> {
    let totalBytes = 0;
    let objectCount = 0;
    let continuationToken: string | undefined;

    do {
      const page = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          ContinuationToken: continuationToken,
          MaxKeys: 1000,
        }),
      );

      for (const object of page.Contents ?? []) {
        totalBytes += object.Size ?? 0;
        objectCount += 1;
      }
      continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (continuationToken);

    this.logger.debug(`Bucket usage: ${objectCount} objects, ${totalBytes} bytes`);
    return { totalBytes, objectCount };
  }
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

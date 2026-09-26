import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  PayloadTooLargeException,
} from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { SessionUser } from '../auth/auth.service';
import { QUOTAS } from '../common/constants/quotas';
import { ErrorReporter } from '../common/observability/error-reporter';
import { DRIZZLE, type Database } from '../db/database.module';
import { userProfile, videos } from '../db/schema';
import { StorageGovernorService } from '../governor/storage-governor.service';
import {
  PART_SIZE,
  PART_URL_TTL_SEC,
  partCountFor,
  partSizeFor,
  STORAGE_PROVIDER,
  storageKeys,
} from '../storage/storage.constants';
import type { StorageProvider } from '../storage/storage.port';
import { toVideoResponse, type VideoResponse, type VideoRow } from '../videos/video.response';
import { VideosService } from '../videos/videos.service';
import type { CompleteUploadInput, PartUrlsInput } from './dto/upload.dto';

export interface UploadInitResponse {
  /** Fixed at 8 MiB. The client must slice at exactly these boundaries. */
  partSize: number;
  /** How many part URLs will ever be minted for this video. */
  partCount: number;
  /** Seconds a minted part URL stays valid. */
  partUrlTtlSec: number;
}

export interface PartUrl {
  partNumber: number;
  url: string;
  /**
   * The exact number of bytes this URL will accept. It is signed into the URL,
   * so a body of any other length is rejected with `403` before it is stored
   * (§2.6.3, verified against B2 on 2026-08-03).
   */
  contentLength: number;
}

/**
 * The multipart upload lifecycle (§4.3 steps 8–11, §8.2).
 *
 * The shape to hold in mind: **NestJS is the policy decision point and the
 * bucket is the data plane.** A 95 MB recording never passes through this
 * process — it goes straight from the browser to B2 on a URL this service
 * minted after checking who is asking, how much they have already used, and
 * whether the global budget has room. That is what lets a 512 MB / 0.1 CPU free
 * instance host a video app at all.
 */
@Injectable()
export class UploadService {
  private readonly logger = new Logger(UploadService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    private readonly videosService: VideosService,
    private readonly governor: StorageGovernorService,
    private readonly errors: ErrorReporter = new ErrorReporter(),
  ) {}

  /**
   * The global admission gate (§14.1 enforcement point 2).
   *
   * Order matters and is not arbitrary: the reservation is taken **before** the
   * multipart upload is created. Reserving first can leave bytes held for an
   * upload that was never started, which an hour's expiry reclaims; creating
   * first can leave a multipart upload holding real billed parts that no
   * reservation covers, which is the failure the governor exists to prevent.
   *
   * Re-entrant on purpose. A client whose `init` timed out will call it again,
   * and the second call must find the same upload rather than orphan the first
   * one — `admit` refreshes an existing reservation instead of taking a second.
   */
  async init(user: SessionUser, videoId: string): Promise<UploadInitResponse> {
    const row = await this.videosService.requireOwned(user, videoId);
    this.assertUploadable(row);

    await this.governor.admit(videoId, row.sizeBytes);

    if (!row.uploadId) {
      const { uploadId } = await this.storage.createMultipart(row.storageKey, row.mimeType);
      const [opened] = await this.db
        .update(videos)
        .set({ uploadId, status: 'uploading', updatedAt: new Date() })
        .where(and(eq(videos.id, videoId), isNull(videos.deletedAt)))
        .returning();
      if (!opened) {
        await this.storage.abortMultipart(row.storageKey, uploadId).catch((error: unknown) => {
          this.errors.capture(error, {
            feature: 'upload',
            operation: 'abort_deleted_upload',
            level: 'warning',
            resourceId: videoId,
          });
        });
        await this.governor.release(videoId);
        throw new ConflictException({
          error: 'video_deleting',
          message: 'Recording is being deleted.',
        });
      }
      this.logger.log(`Upload ${uploadId} opened for video ${videoId} (${row.sizeBytes} bytes)`);
    }

    return {
      partSize: PART_SIZE,
      partCount: partCountFor(row.sizeBytes),
      partUrlTtlSec: PART_URL_TTL_SEC,
    };
  }

  /**
   * Mints presigned PUTs, and is the structural byte ceiling (§2.6.3).
   *
   * Two independent bounds, both enforced here:
   *  - **Part count.** Never more than `ceil(declaredSize / 8 MiB)` distinct
   *    part numbers, ever, for this video.
   *  - **Part size.** Each URL is signed to the exact length of that part, so
   *    even a minted URL cannot carry more than the byte it was sized for.
   *
   * Together they mean the most a client can push per video is exactly what it
   * declared — not "what it declared, plus one part", which is what the plan
   * had to assume before the signing question was settled.
   */
  async partUrls(user: SessionUser, videoId: string, input: PartUrlsInput): Promise<PartUrl[]> {
    const row = await this.videosService.requireOwned(user, videoId);
    const uploadId = this.requireOpenUpload(row);

    const partCount = partCountFor(row.sizeBytes);
    const outOfRange = input.partNumbers.filter((n) => n > partCount);
    if (outOfRange.length > 0) {
      throw new BadRequestException({
        error: 'part_out_of_range',
        message: `This upload has ${partCount} part(s); ${outOfRange.join(', ')} do not exist.`,
      });
    }

    await this.governor.recordPartMints(videoId, input.partNumbers);

    const parts = input.partNumbers.map((partNumber) => ({
      partNumber,
      contentLength: partSizeFor(row.sizeBytes, partNumber),
    }));

    const signed = await this.storage.signPartUrls(row.storageKey, uploadId, parts);
    const lengthByPart = new Map(parts.map((p) => [p.partNumber, p.contentLength]));

    return signed.map(({ partNumber, url }) => {
      const contentLength = lengthByPart.get(partNumber);
      if (contentLength === undefined) {
        /**
         * The provider answered with a part number nobody asked for. Defaulting
         * to 0 here — which this replaces — would hand the client a URL signed
         * for one length while telling it another, and the only symptom would be
         * a 403 from the bucket at upload time with nothing pointing back here.
         * A provider that cannot round-trip a part number has broken the one
         * invariant the byte ceiling rests on, so it fails loudly instead.
         */
        throw new InternalServerErrorException({
          error: 'part_url_mismatch',
          message: 'The storage provider returned a part that was not requested.',
        });
      }
      return { partNumber, url, contentLength };
    });
  }

  /**
   * Assembles the object and reconciles the ledger against reality (§14.1
   * enforcement point 4).
   *
   * `HeadObject` is not a formality. It is the only number in this system that
   * is not a claim, and it is the one the ledger is written from — the client's
   * declared size never touches `storageBytesUsed`.
   */
  async complete(
    user: SessionUser,
    videoId: string,
    input: CompleteUploadInput,
  ): Promise<VideoResponse> {
    const row = await this.videosService.requireOwned(user, videoId);
    const uploadId = this.requireOpenUpload(row);

    const partCount = partCountFor(row.sizeBytes);
    this.assertPartsCoverUpload(input, partCount);

    await this.storage.completeMultipart(row.storageKey, uploadId, input.parts);

    const head = await this.storage.head(row.storageKey);
    if (!head) {
      /**
       * `CompleteMultipartUpload` answered without error and the object is not
       * there. Nothing safe can be concluded about the bytes, so the reservation
       * stays held until it expires rather than being released against an
       * object that may yet appear.
       */
      this.logger.error(`Completed upload for ${videoId} but ${row.storageKey} does not exist`);
      throw new InternalServerErrorException({
        error: 'upload_verification_failed',
        message: 'The upload could not be verified. Please try again.',
      });
    }

    if (head.sizeBytes > QUOTAS.maxVideoBytes) {
      await this.rejectOversized(user, row, head.sizeBytes);
    }

    const thumbnailKey = input.hasThumbnail ? await this.verifiedThumbnailKey(videoId) : null;

    const updated = await this.db.transaction(async (tx) => {
      const [video] = await tx
        .update(videos)
        .set({
          status: 'ready',
          // The verified size replaces the declaration everywhere it is stored.
          sizeBytes: head.sizeBytes,
          thumbnailKey: thumbnailKey ?? row.thumbnailKey,
          uploadId: null,
          updatedAt: new Date(),
        })
        .where(and(eq(videos.id, videoId), isNull(videos.deletedAt)))
        .returning();

      if (!video) {
        throw new ConflictException({
          error: 'video_deleting',
          message: 'Recording is being deleted.',
        });
      }

      /**
       * The per-user counter was incremented by the *declared* size at draft
       * creation, so what is owed here is the difference. Adding the verified
       * size outright would count the video twice.
       */
      const delta = head.sizeBytes - row.sizeBytes;
      if (delta !== 0) {
        await tx
          .update(userProfile)
          .set({ storageBytes: sql`GREATEST(${userProfile.storageBytes} + ${delta}, 0)` })
          .where(eq(userProfile.userId, user.id));
      }

      return video;
    });

    if (!(await this.governor.commit(videoId, head.sizeBytes))) {
      throw new ConflictException({
        error: 'video_deleting',
        message: 'Recording is being deleted.',
      });
    }
    this.logger.log(`Video ${videoId} ready — ${head.sizeBytes} bytes verified`);

    return toVideoResponse(
      updated,
      updated.thumbnailKey ? await this.storage.signGetUrl(updated.thumbnailKey) : null,
    );
  }

  /**
   * Cancels an upload in flight. The draft goes with it: an upload the user
   * abandoned leaves no video. Cleanup keeps its slot until the bucket is empty.
   *
   * Delegating to `deleteVideo` rather than repeating its steps is deliberate —
   * two places that both decrement the same counters is how accounting drifts.
   */
  async abort(user: SessionUser, videoId: string): Promise<void> {
    const row = await this.videosService.requireOwned(user, videoId);
    if (row.status === 'ready') {
      throw new ConflictException({
        error: 'upload_already_complete',
        message: 'This upload has already finished. Delete the recording instead.',
      });
    }

    await this.videosService.deleteVideo(user, videoId);
  }

  /** One presigned PUT for the poster frame produced at finalize (§6.6). */
  async thumbnailUrl(user: SessionUser, videoId: string): Promise<{ url: string }> {
    const row = await this.videosService.requireOwned(user, videoId);
    if (row.status === 'ready') {
      throw new ConflictException({
        error: 'upload_already_complete',
        message: 'This recording is already uploaded.',
      });
    }
    const url = await this.storage.signPutUrl(storageKeys.thumbnail(videoId), 'image/jpeg');
    return { url };
  }

  /**
   * A `ready` video's object is assembled and its bytes are on the ledger;
   * re-opening a multipart upload against the same key would replace it while
   * the ledger went on describing the old one.
   */
  private assertUploadable(row: VideoRow): void {
    if (row.status === 'ready') {
      throw new ConflictException({
        error: 'upload_already_complete',
        message: 'This recording has already been uploaded.',
      });
    }
  }

  private requireOpenUpload(row: VideoRow): string {
    if (!row.uploadId) {
      throw new ConflictException({
        error: 'upload_not_started',
        message: 'Start the upload before requesting part URLs.',
      });
    }
    return row.uploadId;
  }

  private assertPartsCoverUpload(input: CompleteUploadInput, partCount: number): void {
    const numbers = input.parts.map((p) => p.partNumber);
    const unique = new Set(numbers);

    if (unique.size !== numbers.length) {
      throw new BadRequestException({
        error: 'duplicate_parts',
        message: 'Each part may appear once.',
      });
    }

    /**
     * Every part, exactly once, and no others. A gap would assemble a truncated
     * video that looks fine until someone seeks past the missing minute, and an
     * extra part number is a client that has lost track of what it sent.
     */
    const expected = Array.from({ length: partCount }, (_, i) => i + 1);
    const missing = expected.filter((n) => !unique.has(n));
    const unexpected = numbers.filter((n) => n > partCount);

    if (missing.length > 0 || unexpected.length > 0) {
      throw new BadRequestException({
        error: 'incomplete_parts',
        message: `Expected parts 1-${partCount}; ${missing.length ? `missing ${missing.join(', ')}` : `unexpected ${unexpected.join(', ')}`}.`,
      });
    }
  }

  /**
   * The object is larger than a video may be. Delete it, undo the draft, and
   * refuse — §14.1 enforcement point 4, which is what makes the per-video cap
   * real rather than a number in a form.
   *
   * Reachable in practice only if a future provider ignores the signed
   * `Content-Length` that already pins each part, which is exactly why it is
   * still here: the ceiling should not depend on one provider's behaviour.
   */
  private async rejectOversized(user: SessionUser, row: VideoRow, actualBytes: number) {
    this.logger.error(
      `Video ${row.id} completed at ${actualBytes} bytes, over the ${QUOTAS.maxVideoBytes} limit — deleting`,
    );

    await this.storage.delete(row.storageKey).catch((error: unknown) => {
      this.errors.capture(error, {
        feature: 'upload',
        operation: 'delete_oversized_object',
        level: 'warning',
        resourceId: row.id,
      });
    });
    await this.db
      .update(videos)
      .set({ status: 'failed', uploadId: null, updatedAt: new Date() })
      .where(eq(videos.id, row.id));
    await this.videosService.deleteVideo(user, row.id);

    throw new PayloadTooLargeException({
      error: 'video_too_large',
      message: `That recording is ${actualBytes} bytes, over the ${QUOTAS.maxVideoBytes}-byte limit.`,
    });
  }

  /** Trust the client's "I uploaded a poster" only as far as a `HeadObject`. */
  private async verifiedThumbnailKey(videoId: string): Promise<string | null> {
    const key = storageKeys.thumbnail(videoId);
    const head = await this.storage.head(key);
    if (head) return key;

    this.logger.warn(`Video ${videoId} claimed a thumbnail but ${key} is not there`);
    return null;
  }
}

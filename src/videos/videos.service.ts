import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { and, desc, eq, ilike, isNull, lt, ne, sql } from 'drizzle-orm';
import type { SessionUser } from '../auth/auth.service';
import { hashPassword } from '../auth/password';
import { QUOTAS } from '../common/constants/quotas';
import { generateSlug, generateVideoId } from '../common/ids';
import { DRIZZLE, type Database } from '../db/database.module';
import { userProfile, videos } from '../db/schema';
import { StorageGovernorService } from '../governor/storage-governor.service';
import {
  PLAYBACK_URL_TTL_RESTRICTED_SEC,
  PLAYBACK_URL_TTL_SEC,
  STORAGE_PROVIDER,
  storageKeys,
  videoExtensionFor,
} from '../storage/storage.constants';
import type { StorageProvider } from '../storage/storage.port';
import type { CreateVideoInput } from './dto/create-video.dto';
import type { ListVideosQuery } from './dto/list-videos.dto';
import type { UpdateVideoInput } from './dto/update-video.dto';
import { toVideoResponse, type VideoResponse, type VideoRow } from './video.response';

export interface VideoListPage {
  videos: VideoResponse[];
  /** `createdAt` of the last row, or null when this is the final page. */
  nextCursor: string | null;
}

/**
 * Draft creation, the owner's library, and deletion.
 *
 * The upload lifecycle itself lives in `UploadService` — this module owns the
 * row and the per-user quota; that one owns the bytes and the global ledger.
 */
@Injectable()
export class VideosService {
  private readonly logger = new Logger(VideosService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    private readonly governor: StorageGovernorService,
  ) {}

  /**
   * Creates the `draft` row an upload attaches to (§4.3 step 7).
   *
   * The per-user quota is enforced here, inside a transaction that takes
   * `SELECT ... FOR UPDATE` on the caller's `user_profile` row — the same
   * pattern as the global governor and for the same reason: two `POST /videos`
   * arriving together would otherwise both read "9 videos, room for one more"
   * and both pass (§14.1 enforcement point 1).
   *
   * The counters are incremented **here**, at the declared size, not at
   * complete. A draft holds a slot from the moment it exists, which is what
   * stops ten drafts being opened to sidestep a ten-video cap; `complete`
   * later adjusts `storageBytes` by the difference between the declaration and
   * the size the bucket reports, and abort/delete/expiry give the slot back.
   */
  async createDraft(user: SessionUser, input: CreateVideoInput): Promise<VideoResponse> {
    const ext = videoExtensionFor(input.mimeType);
    if (!ext) {
      throw new UnsupportedMediaTypeException({
        error: 'unsupported_container',
        message: `Unsupported recording format "${input.mimeType}". Expected MP4 or WebM.`,
      });
    }

    const id = generateVideoId();

    return this.db.transaction(async (tx) => {
      const [profile] = await tx
        .select()
        .from(userProfile)
        .where(eq(userProfile.userId, user.id))
        .for('update');

      if (!profile) {
        // The sign-up hook and the `/me` read path both create this row, so its
        // absence here means the account is being deleted underneath us.
        throw new NotFoundException({ error: 'profile_not_found', message: 'Profile not found.' });
      }

      if (profile.videoCount >= QUOTAS.maxVideosPerUser) {
        throw new ForbiddenException({
          error: 'quota_videos_exceeded',
          message: `You have reached the limit of ${QUOTAS.maxVideosPerUser} videos. Delete one to record another.`,
        });
      }

      /**
       * No per-user byte total is checked here, on purpose. Ten slots and the
       * 300-second cap in `createVideoSchema` are the whole per-user allowance
       * (see `QUOTAS`), and between them they bound this user's footprint at
       * ~940 MB without asking anyone to reason in megabytes.
       *
       * `storageBytes` is still maintained below — it is what the sidebar
       * reports and what the reconcile job compares the bucket against — it
       * simply no longer refuses anything.
       */

      const [row] = await tx
        .insert(videos)
        .values({
          id,
          slug: generateSlug(),
          ownerId: user.id,
          title: input.title,
          status: 'draft',
          // Seeded from onboarding's answer, changeable per video once sharing
          // lands. Never `restricted`: a new video has no access list (§20 P1).
          visibility:
            profile.defaultVisibility === 'restricted' ? 'private' : profile.defaultVisibility,
          storageKey: storageKeys.video(id, ext),
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          durationMs: input.durationMs,
          width: input.width ?? null,
          height: input.height ?? null,
          recordingMode: input.recordingMode ?? null,
          hasAudio: input.hasAudio,
        })
        .returning();

      await tx
        .update(userProfile)
        .set({
          videoCount: sql`${userProfile.videoCount} + 1`,
          storageBytes: sql`${userProfile.storageBytes} + ${input.sizeBytes}`,
        })
        .where(eq(userProfile.userId, user.id));

      this.logger.log(`Draft video ${row.id} created for ${user.id} (${input.sizeBytes} bytes)`);
      return toVideoResponse(row, null);
    });
  }

  /** The owner's library (§13.2). Cursor-paginated, newest first. */
  async list(user: SessionUser, query: ListVideosQuery): Promise<VideoListPage> {
    const conditions = [
      eq(videos.ownerId, user.id),
      isNull(videos.deletedAt),
      /**
       * A soft-deleted row is already excluded by `deletedAt`; this also hides
       * the `deleted` status, which the purge job sets before the object is
       * gone. Failed uploads stay visible on purpose — a recording that did not
       * make it is something the owner should see and be able to clear, not
       * something that silently vanishes.
       */
      ne(videos.status, 'deleted'),
    ];

    if (query.filter !== 'all') conditions.push(eq(videos.visibility, query.filter));
    if (query.cursor) conditions.push(lt(videos.createdAt, new Date(query.cursor)));
    if (query.q) conditions.push(ilike(videos.title, `%${escapeLike(query.q)}%`));

    // One extra row is the cheapest way to know whether there is a next page
    // without a second `COUNT(*)` over the same predicate.
    const rows = await this.db
      .select()
      .from(videos)
      .where(and(...conditions))
      .orderBy(desc(videos.createdAt))
      .limit(query.limit + 1);

    const page = rows.slice(0, query.limit);
    const nextCursor =
      rows.length > query.limit ? (page.at(-1)?.createdAt.toISOString() ?? null) : null;

    return { videos: await this.withThumbnails(page), nextCursor };
  }

  /**
   * One video, with a playback URL attached.
   *
   * The URL is minted here rather than at a `/playback` endpoint of its own
   * because the owner's page needs the row and the URL together, and a second
   * round trip to sign a string this process already has everything for would
   * buy nothing. Sharing (Phase 4) is where the second endpoint earns its keep:
   * a viewer with a slug and no session needs a different guard in front of it.
   */
  async getOwned(user: SessionUser, videoId: string): Promise<VideoResponse> {
    const row = await this.requireOwned(user, videoId);
    const [response] = await this.withThumbnails([row]);
    return { ...response, playbackUrl: await this.signPlayback(row) };
  }

  /**
   * The video behind a public slug, or null.
   *
   * Deliberately returns the row and decides nothing: **who may see it is
   * `VideoAccessGuard`'s question**, and a lookup that quietly filtered by
   * visibility would be a second, weaker copy of the §9.4 truth table living
   * somewhere nobody thinks to check.
   */
  async findBySlug(slug: string): Promise<VideoRow | null> {
    const [row] = await this.db.select().from(videos).where(eq(videos.slug, slug)).limit(1);
    return row ?? null;
  }

  /**
   * The owner's edits (§16 `PATCH /videos/:id`) — title, description, and the
   * whole of the sharing model (§9.1).
   *
   * The password is the one field that is not stored as it arrives: it is
   * hashed, and **any** change to it (set, replace or clear) bumps
   * `passwordVersion`, which invalidates every access cookie already issued.
   * Clearing has to bump it too — otherwise "remove the password" would leave
   * yesterday's cookie as a perfectly good key to a video whose lock was
   * supposed to be gone.
   */
  async update(
    user: SessionUser,
    videoId: string,
    input: UpdateVideoInput,
  ): Promise<VideoResponse> {
    const row = await this.requireOwned(user, videoId);

    const patch: Partial<typeof videos.$inferInsert> = { updatedAt: new Date() };
    if (input.title !== undefined) patch.title = input.title;
    if (input.description !== undefined) patch.description = input.description || null;
    if (input.visibility !== undefined) patch.visibility = input.visibility;
    if (input.allowComments !== undefined) patch.allowComments = input.allowComments;
    if (input.allowDownload !== undefined) patch.allowDownload = input.allowDownload;
    if (input.expiresAt !== undefined) {
      patch.expiresAt = input.expiresAt === null ? null : new Date(input.expiresAt);
    }
    if (input.password !== undefined) {
      patch.passwordHash = input.password === null ? null : await hashPassword(input.password);
      patch.passwordVersion = row.passwordVersion + 1;
    }

    const [updated] = await this.db
      .update(videos)
      .set(patch)
      .where(eq(videos.id, videoId))
      .returning();

    const [response] = await this.withThumbnails([updated]);
    return { ...response, playbackUrl: await this.signPlayback(updated) };
  }

  /**
   * Presigned GET for the source object, or null when there is nothing to play.
   *
   * `ready` is the only status with a complete object behind it: a `draft` has
   * no bytes, an `uploading` row has parts that have not been assembled, and a
   * `failed` one has an abandoned multipart. Signing any of those hands the
   * browser a URL that 404s from the bucket, which is a worse way to say "this
   * isn't playable" than a null the page can render an explanation for.
   *
   * The TTL is the shorter of the two for a `restricted` video: the URL is a
   * bearer token, so the more selective the audience the less time it should
   * stay useful if it escapes (§15.1).
   *
   * Public because the watch path signs the same URL for a viewer who has
   * already been through `VideoAccessGuard`. One implementation, so a change to
   * the TTL policy cannot apply to the owner and miss the audience it was
   * written for — this method decides *how* to sign, never *whether* to.
   */
  async signPlayback(row: VideoRow): Promise<string | null> {
    if (row.status !== 'ready') return null;
    const ttl =
      row.visibility === 'restricted' ? PLAYBACK_URL_TTL_RESTRICTED_SEC : PLAYBACK_URL_TTL_SEC;
    return this.storage.signGetUrl(row.storageKey, ttl);
  }

  /**
   * Soft delete (§8.5). The row is marked and the quota is given back
   * immediately — the object itself is purged by the sweeper a week later,
   * which is what makes an undo possible and keeps the UI instant.
   *
   * The ledger decrements happen in the same transaction as the mark, per §8.5:
   * doing it when the object is finally purged would leave a week of budget
   * held by videos the user has already deleted.
   */
  async softDelete(user: SessionUser, videoId: string): Promise<void> {
    const row = await this.requireOwned(user, videoId);

    await this.db.transaction(async (tx) => {
      await tx
        .update(videos)
        .set({ status: 'deleted', deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(videos.id, videoId));

      await tx
        .update(userProfile)
        .set({
          videoCount: sql`GREATEST(${userProfile.videoCount} - 1, 0)`,
          storageBytes: sql`GREATEST(${userProfile.storageBytes} - ${row.sizeBytes}, 0)`,
        })
        .where(eq(userProfile.userId, user.id));
    });

    /**
     * Only `ready` bytes were ever added to the global ledger — a draft's are
     * held as a *reservation*, which is released instead. Decrementing for a
     * draft would take the same bytes out twice.
     */
    if (row.status === 'ready') {
      await this.governor.recordDeletion(row.sizeBytes);
    } else {
      await this.governor.release(videoId);
      await this.abortDanglingUpload(row);
    }
  }

  /** Shared by upload and playback: 404 rather than 403 for someone else's video. */
  async requireOwned(user: SessionUser, videoId: string): Promise<VideoRow> {
    const [row] = await this.db
      .select()
      .from(videos)
      .where(and(eq(videos.id, videoId), eq(videos.ownerId, user.id), isNull(videos.deletedAt)))
      .limit(1);

    if (!row) {
      /**
       * 404 and not 403, deliberately. A 403 would confirm the id exists, which
       * turns `GET /videos/:id` into an oracle for enumerating other people's
       * videos — the reason slugs are random in the first place (§15.1).
       */
      throw new NotFoundException({ error: 'video_not_found', message: 'Video not found.' });
    }
    return row;
  }

  private async withThumbnails(rows: VideoRow[]): Promise<VideoResponse[]> {
    return Promise.all(
      rows.map(async (row) =>
        toVideoResponse(
          row,
          row.thumbnailKey
            ? await this.storage.signGetUrl(row.thumbnailKey, PLAYBACK_URL_TTL_SEC)
            : null,
        ),
      ),
    );
  }

  /**
   * Best-effort abort of a multipart upload a deleted draft left behind.
   *
   * Failing here must not fail the delete: the sweeper aborts anything older
   * than a day and the bucket's own lifecycle rule is the backstop, so the cost
   * of a miss is bounded and temporary — whereas a delete that 500s because the
   * bucket was briefly unreachable leaves the user with a video they asked us
   * twice to remove.
   */
  private async abortDanglingUpload(row: VideoRow): Promise<void> {
    if (!row.uploadId) return;
    try {
      await this.storage.abortMultipart(row.storageKey, row.uploadId);
    } catch (error) {
      this.logger.warn(
        `Could not abort multipart ${row.uploadId} for ${row.id}: ${String(error)} — leaving it to the sweeper`,
      );
    }
  }
}

/** `%` and `_` are wildcards in `ILIKE`; a search for "50%" must mean "50%". */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

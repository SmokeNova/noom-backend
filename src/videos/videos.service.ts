import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { and, eq, ilike, isNotNull, isNull, ne, or, sql, type SQL } from 'drizzle-orm';
import { ErrorReporter } from '../common/observability/error-reporter';
import type { SessionUser } from '../auth/auth.service';
import { QUOTAS } from '../common/constants/quotas';
import { generateSlug, generateVideoId } from '../common/ids';
import { DRIZZLE, type Database } from '../db/database.module';
import {
  APP_STATE_ID,
  appState,
  transcripts,
  uploadReservations,
  userProfile,
  videoViews,
  videos,
} from '../db/schema';
import {
  PART_URL_TTL_SEC,
  PLAYBACK_URL_TTL_SEC,
  STORAGE_PROVIDER,
  storageKeys,
  videoExtensionFor,
} from '../storage/storage.constants';
import type { StorageProvider } from '../storage/storage.port';
import { downloadFilename } from './download-filename';
import type { CreateVideoInput } from './dto/create-video.dto';
import type { ListVideosQuery } from './dto/list-videos.dto';
import type { UpdateVideoInput } from './dto/update-video.dto';
import { SORT_SPECS, decodeCursor, encodeCursor } from './list-cursor';
import { toVideoResponse, type VideoResponse, type VideoRow } from './video.response';

export interface VideoListPage {
  videos: VideoResponse[];
  /** Opaque position of the last row, or null when this is the final page. */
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
    private readonly errors: ErrorReporter = new ErrorReporter(),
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
          message: `You have reached the limit of ${QUOTAS.maxVideosPerUser} recordings. Delete one to record another.`,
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
          // Seeded from onboarding's answer and changeable per video.
          visibility: profile.defaultVisibility,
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

  /**
   * The owner's library — search, sort, transcript filtering, and keyset pagination.
   *
   * The one join in here is `transcripts`, and it is a `LEFT JOIN` for two
   * different reasons at once: it is what lets `?q=` reach **spoken words** as
   * well as titles (§12.5, the "find the video where I said 'rate limiting'"
   * demo), and it is what `?hasTranscript=` reads. An inner join would quietly
   * turn every search into "search videos that have a transcript".
   */
  async list(user: SessionUser, query: ListVideosQuery): Promise<VideoListPage> {
    const conditions: SQL[] = [
      eq(videos.ownerId, user.id),
      /**
       * Pending deletions remain visible to their owner without a signed URL,
       * so they can see why a quota slot is still held and retry cleanup.
       * Legacy `deleted` rows had their counters released already.
       */
      ne(videos.status, 'deleted'),
    ];

    if (query.filter !== 'all') conditions.push(eq(videos.visibility, query.filter));
    if (query.hasTranscript !== undefined) {
      conditions.push(
        query.hasTranscript ? isNotNull(transcripts.videoId) : isNull(transcripts.videoId),
      );
    }

    const search = query.q ? this.searchCondition(query.q) : null;
    if (search) conditions.push(search);

    const keyset = query.cursor ? this.keysetCondition(query) : null;
    if (keyset) conditions.push(keyset);

    // One extra row is the cheapest way to know whether there is a next page
    // without a second `COUNT(*)` over the same predicate.
    const rows = await this.db
      .select({ video: videos })
      .from(videos)
      .leftJoin(transcripts, eq(transcripts.videoId, videos.id))
      .where(and(...conditions))
      .orderBy(...this.orderFor(query.sort))
      .limit(query.limit + 1);

    const page = rows.slice(0, query.limit).map((r) => r.video);
    const last = page.at(-1);
    const nextCursor = rows.length > query.limit && last ? encodeCursor(query.sort, last) : null;

    return { videos: await this.withThumbnails(page), nextCursor };
  }

  /**
   * Title match **or** transcript match (§12.5).
   *
   * Two different matchers on purpose. A title is a short string the user typed
   * and half-remembers, so a substring `ILIKE` is what "search" means there —
   * `to_tsvector` would stem "recording" to "record" and refuse to match
   * "rec". The transcript is prose, where the opposite holds: stemming and stop
   * words are the whole value, and a substring scan over every transcript in the
   * table would ignore the GIN index that exists for exactly this query.
   *
   * `websearch_to_tsquery` rather than `plainto_tsquery` because it accepts what
   * people actually type into a search box — quoted phrases, `or`, a leading `-`
   * — and, critically, **never raises on malformed input**. `to_tsquery` throws
   * a syntax error on a stray `&`, which would turn a half-typed query into a 500.
   */
  private searchCondition(q: string): SQL {
    return or(
      ilike(videos.title, `%${escapeLike(q)}%`),
      // `search_vector` is a generated column added by migration 0001 and
      // deliberately absent from the Drizzle schema (see `db/schema/transcripts.ts`),
      // so it is named in raw SQL rather than through the query builder.
      sql`transcripts.search_vector @@ websearch_to_tsquery('english', ${q})`,
    ) as SQL;
  }

  /**
   * "Strictly after the cursor's row, in the active ordering."
   *
   * Expressed as a **row-value comparison** — `(view_count, id) < (:v, :id)` —
   * rather than the `a < :v OR (a = :v AND id < :id)` it expands to. The two are
   * equivalent to Postgres, which can drive an index scan from either, but only
   * one of them stays readable when the sort direction flips, and only one makes
   * it obvious that the tiebreak is part of the comparison rather than an extra
   * condition someone can drop.
   *
   * The cursor's value is bound as a parameter and cast by the column's own
   * type, so a `view_count` cursor carrying "yesterday" is a type error at the
   * database rather than a silently different result set.
   */
  private keysetCondition(query: ListVideosQuery): SQL | null {
    const decoded = query.cursor ? decodeCursor(query.cursor) : null;
    if (!decoded) return null;

    const spec = SORT_SPECS[query.sort];
    const column = sql.raw(`videos.${spec.column}`);
    const comparator = spec.direction === 'desc' ? sql.raw('<') : sql.raw('>');
    const value =
      spec.column === 'created_at'
        ? sql`${new Date(decoded.value)}::timestamptz`
        : sql`${Number(decoded.value)}::integer`;

    return sql`(${column}, videos.id) ${comparator} (${value}, ${decoded.id}::uuid)`;
  }

  private orderFor(sort: ListVideosQuery['sort']): SQL[] {
    const spec = SORT_SPECS[sort];
    const direction = sql.raw(spec.direction === 'desc' ? 'DESC' : 'ASC');
    return [sql`${sql.raw(`videos.${spec.column}`)} ${direction}`, sql`videos.id ${direction}`];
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
   * The owner's edits: title, description, the private/link choice, and whether
   * a viewer may download a copy.
   */
  async update(
    user: SessionUser,
    videoId: string,
    input: UpdateVideoInput,
  ): Promise<VideoResponse> {
    await this.requireOwned(user, videoId);

    const patch: Partial<typeof videos.$inferInsert> = { updatedAt: new Date() };
    if (input.title !== undefined) patch.title = input.title;
    if (input.description !== undefined) patch.description = input.description || null;
    if (input.visibility !== undefined) patch.visibility = input.visibility;
    if (input.allowDownload !== undefined) patch.allowDownload = input.allowDownload;

    const [updated] = await this.db
      .update(videos)
      .set(patch)
      .where(and(eq(videos.id, videoId), isNull(videos.deletedAt)))
      .returning();

    if (!updated) {
      throw new NotFoundException({ error: 'video_not_found', message: 'Recording not found.' });
    }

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
   * Public because the watch path signs the same URL for a viewer who has
   * already been through `VideoAccessGuard`. One implementation, so a change to
   * the TTL policy cannot apply to the owner and miss the audience it was
   * written for — this method decides *how* to sign, never *whether* to.
   */
  async signPlayback(row: VideoRow): Promise<string | null> {
    if (row.deletedAt || row.status !== 'ready') return null;
    return this.storage.signGetUrl(row.storageKey, PLAYBACK_URL_TTL_SEC);
  }

  /**
   * The same object, signed to arrive as a file rather than as a page.
   *
   * Beside `signPlayback` and sharing its TTL policy for the same reason that
   * one is public: a download and a playback are the same grant over the same
   * bytes, so a change to how long either stays valid must not be able to apply
   * to one and miss the other. Whether the caller is *allowed* to download is
   * decided before this is reached, exactly as with playback.
   */
  async signDownload(row: VideoRow): Promise<string | null> {
    if (row.deletedAt || row.status !== 'ready') return null;
    return this.storage.signDownloadUrl(
      row.storageKey,
      downloadFilename(row.title, row.slug, row.mimeType),
      PLAYBACK_URL_TTL_SEC,
    );
  }

  /** Hides access first; only a verified bucket purge can release the slot. */
  async deleteVideo(user: SessionUser, videoId: string): Promise<boolean> {
    const [row] = await this.db
      .select()
      .from(videos)
      .where(and(eq(videos.id, videoId), eq(videos.ownerId, user.id)))
      .limit(1);
    if (!row) {
      throw new NotFoundException({ error: 'video_not_found', message: 'Recording not found.' });
    }

    if (!row.deletedAt) {
      await this.db.transaction(async (tx) => {
        const [marked] = await tx
          .update(videos)
          .set({ deletedAt: new Date() })
          .where(and(eq(videos.id, videoId), isNull(videos.deletedAt)))
          .returning({ id: videos.id });
        if (!marked) return;
        // These rows serve no purpose during storage retry, and cannot be restored.
        await tx.delete(transcripts).where(eq(transcripts.videoId, videoId));
        await tx.delete(videoViews).where(eq(videoViews.videoId, videoId));
      });
    }
    return this.finishDeletion(videoId);
  }

  /** Retryable after a process crash or any partial Backblaze failure. */
  async finishDeletion(videoId: string): Promise<boolean> {
    const [row] = await this.db.select().from(videos).where(eq(videos.id, videoId)).limit(1);
    if (!row) return true;
    if (!row.deletedAt) return false;

    try {
      if (row.uploadId) {
        await this.storage.abortMultipart(row.storageKey, row.uploadId).catch((error: unknown) => {
          if (!isMissingUpload(error)) throw error;
        });
      }
      if (row.storageKey) await this.storage.delete(row.storageKey);
      // A thumbnail PUT can exist even when upload completion never saved its key.
      await this.storage.delete(storageKeys.thumbnail(row.id));

      // URLs issued before deletion can still PUT for 15 minutes. Ready videos
      // stop receiving thumbnail URLs; their last upload URL predates updatedAt.
      const safeAfter =
        row.status === 'ready'
          ? row.updatedAt.getTime() + PART_URL_TTL_SEC * 1000
          : row.deletedAt.getTime() + PART_URL_TTL_SEC * 1000;
      if (row.status !== 'deleted' && Date.now() < safeAfter) {
        this.scheduleRetry(videoId, safeAfter);
        return false;
      }

      // A retry after the URL window lists again and removes any late PUT.
    } catch (error) {
      this.errors.capture(error, {
        feature: 'videos',
        operation: 'delete_media',
        level: 'warning',
        resourceId: row.id,
      });
      return false;
    }

    await this.db.transaction(async (tx) => {
      await tx.select().from(appState).where(eq(appState.id, APP_STATE_ID)).for('update');
      const [reservation] = await tx
        .delete(uploadReservations)
        .where(eq(uploadReservations.videoId, videoId))
        .returning();
      const [removed] = await tx.delete(videos).where(eq(videos.id, videoId)).returning();
      if (!removed) return; // A second retry already finished it.
      if (reservation) {
        await tx
          .update(appState)
          .set({
            storageBytesReserved: sql`GREATEST(${appState.storageBytesReserved} - ${reservation.bytes}, 0)`,
          })
          .where(eq(appState.id, APP_STATE_ID));
      }
      // Old soft-deleted rows had already refunded quota and bytes.
      if (removed.status === 'deleted') return;
      await tx
        .update(userProfile)
        .set({
          videoCount: sql`GREATEST(${userProfile.videoCount} - 1, 0)`,
          storageBytes: sql`GREATEST(${userProfile.storageBytes} - ${removed.sizeBytes}, 0)`,
        })
        .where(eq(userProfile.userId, removed.ownerId));
      if (removed.status === 'ready') {
        await tx
          .update(appState)
          .set({
            storageBytesUsed: sql`GREATEST(${appState.storageBytesUsed} - ${removed.sizeBytes}, 0)`,
          })
          .where(eq(appState.id, APP_STATE_ID));
      }
    });
    return true;
  }

  private scheduleRetry(videoId: string, safeAfter: number): void {
    const timer = setTimeout(
      () => {
        void this.finishDeletion(videoId).catch((error: unknown) => {
          this.errors.capture(error, {
            feature: 'videos',
            operation: 'retry_delete',
            level: 'warning',
            resourceId: videoId,
          });
        });
      },
      Math.max(safeAfter - Date.now(), 1_000),
    );
    timer.unref();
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
      throw new NotFoundException({ error: 'video_not_found', message: 'Recording not found.' });
    }
    return row;
  }

  private async withThumbnails(rows: VideoRow[]): Promise<VideoResponse[]> {
    return Promise.all(
      rows.map(async (row) =>
        toVideoResponse(
          row,
          row.thumbnailKey && !row.deletedAt
            ? await this.storage.signGetUrl(row.thumbnailKey, PLAYBACK_URL_TTL_SEC)
            : null,
        ),
      ),
    );
  }
}

function isMissingUpload(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return candidate.name === 'NoSuchUpload' || candidate.$metadata?.httpStatusCode === 404;
}

/** `%` and `_` are wildcards in `ILIKE`; a search for "50%" must mean "50%". */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

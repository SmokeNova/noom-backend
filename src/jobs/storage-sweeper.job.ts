import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { and, eq, isNotNull, lt, ne, sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../db/database.module';
import { userProfile, videos } from '../db/schema';
import { ErrorReporter } from '../common/observability/error-reporter';
import { StorageGovernorService } from '../governor/storage-governor.service';
import { STORAGE_PROVIDER } from '../storage/storage.constants';
import type { StorageProvider } from '../storage/storage.port';

/** How long a soft-deleted video's object survives, so an undo stays possible (§2.6.4 step 7). */
const PURGE_AFTER_DAYS = 7;

/** Anything still mid-upload after this is abandoned, not slow (§8.2). */
const ABANDONED_UPLOAD_HOURS = 24;

/**
 * An avatar object no row claims after this long was never committed. Far longer
 * than `AVATAR.putUrlTtlSec`, so a live upload can never be caught by it.
 */
const ORPHANED_AVATAR_HOURS = 24;

/** Everything `storageKeys.avatar` writes lives under here. */
const AVATAR_PREFIX = 'avatars/';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Reclamation, so the kill switch is recoverable (§15.3, §2.6.4 step 7).
 *
 * **Six-hourly, and not more often.** Every wake-up holds Neon's compute up for
 * at least its five-minute suspend window whether or not the job finds work, and
 * that window — not query volume — is what the 100 CU-hour budget is spent on.
 * Hourly would be ~15 CU-hours a month, 15% of the year's budget, to discover
 * four times an hour that there is nothing to sweep. The detection window this
 * buys is six hours against a cost model (§2.6.2) where a gigabyte of overshoot
 * caught within a *day* rounds to $0.0005.
 *
 * The two jobs are staggered onto different hours rather than fired together —
 * not to spread load, but because several jobs sharing one five-minute wake
 * window cost exactly what one costs, and two windows cost two.
 */
@Injectable()
export class StorageSweeperJob {
  private readonly logger = new Logger(StorageSweeperJob.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    private readonly governor: StorageGovernorService,
    private readonly errors: ErrorReporter = new ErrorReporter(),
  ) {}

  @Cron(CronExpression.EVERY_6_HOURS, { name: 'storage-sweep' })
  async sweep(): Promise<void> {
    this.logger.log('Storage sweep starting');
    try {
      const released = await this.releaseExpiredReservations();
      const aborted = await this.abortAbandonedUploads();
      const purged = await this.purgeDeletedObjects();
      const avatars = await this.purgeOrphanedAvatars();
      this.logger.log(
        `Storage sweep done — ${released} reservation(s) released, ${aborted} upload(s) aborted, ` +
          `${purged} object(s) purged, ${avatars} orphaned avatar(s) removed`,
      );
    } catch (error) {
      // A throw here would take down the scheduler's next run with it.
      this.errors.capture(error, { feature: 'storage', operation: 'sweep' });
    }
  }

  /**
   * An `init` that never completed holds budget no object occupies — a leaked
   * reservation is a self-inflicted outage (§5.9) — so the *global* reservation
   * is released here and the multipart upload aborted.
   *
   * The **user's** quota slot is deliberately not refunded. The row is marked
   * `failed` rather than soft-deleted, so it stays in the library behind a
   * "Failed" badge: the user recorded something, it did not upload, and telling
   * them that is worth more than the slot. Deleting it refunds the slot the
   * usual way (§8.5). Silently disappearing a 300-second take because a job ran
   * would be the worse trade.
   */
  private async releaseExpiredReservations(): Promise<number> {
    const expired = await this.governor.findExpiredReservations();

    for (const { videoId } of expired) {
      const [row] = await this.db.select().from(videos).where(eq(videos.id, videoId)).limit(1);
      if (row?.uploadId) {
        await this.storage.abortMultipart(row.storageKey, row.uploadId).catch((error: unknown) => {
          this.errors.capture(error, {
            feature: 'storage',
            operation: 'abort_expired_upload',
            level: 'warning',
            resourceId: videoId,
          });
        });
      }
      await this.governor.release(videoId);
      await this.db
        .update(videos)
        .set({ status: 'failed', uploadId: null, updatedAt: new Date() })
        .where(and(eq(videos.id, videoId), ne(videos.status, 'ready')));
    }

    return expired.length;
  }

  /**
   * The backstop for uploads whose reservation has already gone — a row still
   * carrying an `uploadId` a day later has parts sitting in the bucket, and
   * uploaded parts are billed storage until the upload is aborted or completed
   * (§8.2's correction to rev 2). The bucket's own lifecycle rule catches these
   * too; this runs first because a day of billed parts is a day too many.
   */
  private async abortAbandonedUploads(): Promise<number> {
    const cutoff = new Date(Date.now() - ABANDONED_UPLOAD_HOURS * 60 * 60 * 1000);

    const stale = await this.db
      .select()
      .from(videos)
      .where(
        and(isNotNull(videos.uploadId), ne(videos.status, 'ready'), lt(videos.updatedAt, cutoff)),
      );

    for (const row of stale) {
      if (!row.uploadId) continue;
      try {
        await this.storage.abortMultipart(row.storageKey, row.uploadId);
      } catch (error) {
        this.errors.capture(error, {
          feature: 'storage',
          operation: 'abort_abandoned_upload',
          level: 'warning',
          resourceId: row.id,
        });
        continue;
      }
      await this.governor.release(row.id);
      await this.db
        .update(videos)
        .set({ status: 'failed', uploadId: null, updatedAt: new Date() })
        .where(eq(videos.id, row.id));
    }

    return stale.length;
  }

  /**
   * Hard-deletes the objects behind videos soft-deleted more than a week ago.
   *
   * The row is kept and marked `deleted` rather than dropped: it is the record
   * that these bytes were accounted for, and the nightly rebuild reads video
   * rows. The ledger was already decremented when the user pressed delete
   * (§8.5), so nothing is decremented twice here.
   */
  private async purgeDeletedObjects(): Promise<number> {
    const cutoff = new Date(Date.now() - PURGE_AFTER_DAYS * DAY_MS);

    const purgeable = await this.db
      .select()
      .from(videos)
      .where(
        and(
          eq(videos.status, 'deleted'),
          isNotNull(videos.deletedAt),
          lt(videos.deletedAt, cutoff),
          isNotNull(videos.storageKey),
        ),
      );

    let purged = 0;
    for (const row of purgeable) {
      try {
        await this.storage.delete(row.storageKey);
        if (row.thumbnailKey) await this.storage.delete(row.thumbnailKey);
      } catch (error) {
        this.errors.capture(error, {
          feature: 'storage',
          operation: 'purge_recording',
          level: 'warning',
          resourceId: row.id,
        });
        continue;
      }
      /**
       * `storageKey` is `NOT NULL`, so "already purged" is recorded by zeroing
       * the size and clearing the thumbnail rather than by nulling the key. The
       * empty string is never a key we would sign, and it keeps the next sweep
       * from re-deleting an object that is already gone.
       */
      await this.db
        .update(videos)
        .set({ storageKey: '', thumbnailKey: null, sizeBytes: 0, updatedAt: new Date() })
        .where(eq(videos.id, row.id));
      purged += 1;
    }

    return purged;
  }

  /**
   * Avatar objects no `user_profile` row claims.
   *
   * The avatar flow mints a presigned PUT and adopts the object only once
   * `HeadObject` has seen it, which is the right ordering — an account must never
   * point at a picture that did not arrive — and it leaves exactly one loose end:
   * a client that uploads and then closes the tab. That object is invisible to
   * every query in this codebase, because nothing references it, and it is
   * billed.
   *
   * So this is the only sweep that starts from the **bucket** rather than from
   * the database, which is also why the age check matters: a listing taken while
   * somebody is mid-upload would otherwise delete the object out from under the
   * commit call that is about to adopt it. A day is far longer than the five
   * minutes a PUT URL is valid for.
   *
   * The prefix keeps this cheap — one Class C transaction per 1000 objects, over
   * a set bounded by the number of accounts.
   */
  private async purgeOrphanedAvatars(): Promise<number> {
    const cutoff = new Date(Date.now() - ORPHANED_AVATAR_HOURS * 60 * 60 * 1000);

    const objects = await this.storage.list(AVATAR_PREFIX);
    if (objects.length === 0) return 0;

    const claimed = new Set(
      (
        await this.db
          .select({ key: userProfile.avatarKey })
          .from(userProfile)
          .where(isNotNull(userProfile.avatarKey))
      ).map((row) => row.key),
    );

    let removed = 0;
    for (const object of objects) {
      if (claimed.has(object.key)) continue;
      // No `LastModified` means the provider did not say; treat that as "too
      // recent to judge" rather than deleting something we cannot date.
      if (!object.lastModified || object.lastModified >= cutoff) continue;

      try {
        await this.storage.delete(object.key);
      } catch (error) {
        this.errors.capture(error, {
          feature: 'storage',
          operation: 'purge_orphaned_avatar',
          level: 'warning',
        });
        continue;
      }
      removed += 1;
    }

    /**
     * No ledger credit here, deliberately. An orphan was never committed, so
     * `recordAddition` was never called for it and its bytes were never in
     * `storageBytesUsed` — they were only ever in the bucket, which is exactly
     * the gap the reconcile reports as drift and this job closes.
     */
    return removed;
  }
}

/** Kept out of the class so the SQL that rebuilds counters is greppable. */
export const rebuildUserCountersSql = sql`
  UPDATE user_profile p SET
    video_count = COALESCE(v.count, 0),
    storage_bytes = COALESCE(v.bytes, 0)
  FROM (
    SELECT u.id AS user_id,
           COUNT(vi.id) FILTER (WHERE vi.id IS NOT NULL) AS count,
           COALESCE(SUM(vi.size_bytes), 0) AS bytes
    FROM "user" u
    LEFT JOIN videos vi ON vi.owner_id = u.id AND vi.deleted_at IS NULL AND vi.status <> 'deleted'
    GROUP BY u.id
  ) v
  WHERE p.user_id = v.user_id
`;

import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { eq, gt, lt, sql, sum } from 'drizzle-orm';
import { QUOTAS } from '../common/constants/quotas';
import { ErrorReporter } from '../common/observability/error-reporter';
import type { Env } from '../config/env.schema';
import { DRIZZLE, type Database } from '../db/database.module';
import { APP_STATE_ID, appState, uploadReservations, userProfile, videos } from '../db/schema';
import {
  decideAdmission,
  isOverTripRatio,
  isOverWarnRatio,
  type LedgerSnapshot,
} from './admission';
import { InsufficientStorageException } from './insufficient-storage.exception';

export interface LedgerState extends LedgerSnapshot {
  budgetBytes: number;
  uploadsDisabledReason: string | null;
  uploadsDisabledAt: Date | null;
  lastReconciledAt: Date | null;
  reconciledBytes: number | null;
  reconcileDriftBytes: number | null;
}

/**
 * The global storage ledger and the upload kill switch (§2.6.4).
 *
 * This is the single most load-bearing service in the API: it is the difference
 * between a project that costs nothing and one that quietly bills. Everything
 * here follows from one property of the architecture (§2.6.3) — **the bucket is
 * private and the only writer is a presigned URL this process mints** — so
 * refusing to mint is not advice to a client, it is the absence of the
 * capability.
 *
 * Three invariants, each of which has a test:
 *
 *  1. A reservation row and the `storageBytesReserved` increment are written in
 *     **one** transaction, behind `SELECT ... FOR UPDATE` on the singleton
 *     `app_state` row. That row is the lock that serializes every admission
 *     decision in the system — the alternative, post-hoc accounting, loses to
 *     concurrency: N simultaneous inits each see the same "there is room".
 *  2. A reservation is destroyed in the same transaction as either a
 *     `storageBytesUsed` increment (complete) or a plain release (abort,
 *     expiry). A leaked reservation is a self-inflicted outage — it holds budget
 *     that no object occupies.
 *  3. `storageBytesUsed` is only ever written from a `HeadObject` size. Never
 *     from a number a client sent us.
 */
@Injectable()
export class StorageGovernorService {
  private readonly logger = new Logger(StorageGovernorService.name);
  private readonly budgetBytes: number;
  private readonly warnRatio: number;
  private readonly tripRatio: number;

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    config: ConfigService<Env, true>,
    private readonly errors: ErrorReporter = new ErrorReporter(),
  ) {
    this.budgetBytes = config.get('GLOBAL_STORAGE_BUDGET_BYTES', { infer: true });
    this.warnRatio = config.get('STORAGE_WARN_RATIO', { infer: true });
    this.tripRatio = config.get('STORAGE_TRIP_RATIO', { infer: true });
  }

  /**
   * The admission gate. Reserves `declaredSize` bytes against the global budget
   * for `videoId`, or throws the status code the web app branches on.
   *
   * Idempotent per video: re-running `upload/init` for a video that already
   * holds a reservation refreshes its expiry instead of reserving a second time.
   * Without that, a client retrying a timed-out init would double-count itself
   * out of the budget, and the duplicate would only be reclaimed an hour later.
   */
  async admit(videoId: string, declaredSize: number): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [state] = await tx
        .select()
        .from(appState)
        .where(eq(appState.id, APP_STATE_ID))
        .for('update');

      if (!state) {
        // Migration 0001 seeds this row. Its absence is a broken deployment, and
        // admitting bytes against a ledger that does not exist is exactly the
        // failure this service exists to prevent — so it fails closed.
        throw new ServiceUnavailableException({
          error: 'storage_paused',
          message: 'The storage ledger is unavailable.',
        });
      }

      const [existing] = await tx
        .select()
        .from(uploadReservations)
        .where(eq(uploadReservations.videoId, videoId));

      if (existing) {
        await tx
          .update(uploadReservations)
          .set({ expiresAt: this.reservationExpiry() })
          .where(eq(uploadReservations.videoId, videoId));
        return;
      }

      const outcome = decideAdmission(state, { declaredSize, budgetBytes: this.budgetBytes });
      if (!outcome.admitted) throw toAdmissionException(outcome.reason);

      await tx.insert(uploadReservations).values({
        videoId,
        bytes: declaredSize,
        expiresAt: this.reservationExpiry(),
      });
      await tx
        .update(appState)
        .set({ storageBytesReserved: sql`${appState.storageBytesReserved} + ${declaredSize}` })
        .where(eq(appState.id, APP_STATE_ID));
    });
  }

  /**
   * Converts a reservation into occupancy at the **verified** size (§2.6.4 step
   * 4). Returns the number of bytes actually added to the ledger.
   *
   * `verifiedBytes` comes from `HeadObject`, which is why this takes a number
   * rather than reading the reservation's declared size: the declared size was a
   * client's claim and the ledger does not record claims.
   */
  async commit(videoId: string, verifiedBytes: number): Promise<boolean> {
    const committed = await this.db.transaction(async (tx) => {
      await tx.select().from(appState).where(eq(appState.id, APP_STATE_ID)).for('update');

      // The video update and ledger commit are separate transactions. Hold its
      // row lock so deletion cannot finish between this check and the credit.
      const [video] = await tx
        .select({ deletedAt: videos.deletedAt })
        .from(videos)
        .where(eq(videos.id, videoId))
        .for('update');
      if (!video || video.deletedAt) return false;

      const [reservation] = await tx
        .delete(uploadReservations)
        .where(eq(uploadReservations.videoId, videoId))
        .returning();

      /**
       * `GREATEST(…, 0)` on the reserved counter, here and in `release`: a
       * reservation swept for expiry has already decremented it, and a complete
       * that lands afterwards would otherwise drive it negative. A negative
       * reserved count reads as free budget that does not exist, which is the
       * one direction of drift this system must not have.
       */
      await tx
        .update(appState)
        .set({
          storageBytesUsed: sql`${appState.storageBytesUsed} + ${verifiedBytes}`,
          ...(reservation
            ? {
                storageBytesReserved: sql`GREATEST(${appState.storageBytesReserved} - ${reservation.bytes}, 0)`,
              }
            : {}),
        })
        .where(eq(appState.id, APP_STATE_ID));
      return true;
    });

    if (committed) await this.warnIfNearBudget();
    return committed;
  }

  /**
   * Releases a reservation without recording occupancy — the abort path, and
   * the sweeper's. Safe to call for a video that holds none.
   */
  async release(videoId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.select().from(appState).where(eq(appState.id, APP_STATE_ID)).for('update');

      const [reservation] = await tx
        .delete(uploadReservations)
        .where(eq(uploadReservations.videoId, videoId))
        .returning();

      if (!reservation) return;

      await tx
        .update(appState)
        .set({
          storageBytesReserved: sql`GREATEST(${appState.storageBytesReserved} - ${reservation.bytes}, 0)`,
        })
        .where(eq(appState.id, APP_STATE_ID));
    });
  }

  /**
   * Gives bytes back to the global ledger when an object is deleted (§8.5).
   *
   * Called from the same transaction boundary as the row it describes wherever
   * that is possible; where it is not (the purge job deletes objects one at a
   * time, outside any row's transaction) it is called after the object is gone,
   * so a crash leaves the ledger *over*-counting. That is the safe direction:
   * the nightly reconcile corrects it, and until it does the only cost is
   * budget we are not using.
   */
  async recordDeletion(bytes: number): Promise<void> {
    if (bytes <= 0) return;
    await this.db
      .update(appState)
      .set({ storageBytesUsed: sql`GREATEST(${appState.storageBytesUsed} - ${bytes}, 0)` })
      .where(eq(appState.id, APP_STATE_ID));
  }

  /**
   * Bytes that entered the bucket without going through `admit` → `commit`.
   *
   * There is exactly one caller — a profile picture — and it deliberately does
   * not take a reservation. The admission gate exists to serialize decisions
   * about *large, concurrent, client-declared* uploads; an avatar is 2 MiB at the
   * absolute worst, one per account, replacing the object it succeeds. Routing it
   * through `admit` would take the `FOR UPDATE` lock that every recording in the
   * system queues behind, to reserve a rounding error.
   *
   * What it does not skip is the accounting: `bytes` is a `HeadObject` size like
   * every other number this ledger holds, and `rebuildFromRows` sums the same
   * column, so a reconcile agrees rather than reporting drift.
   */
  async recordAddition(bytes: number): Promise<void> {
    if (bytes <= 0) return;
    await this.db
      .update(appState)
      .set({ storageBytesUsed: sql`${appState.storageBytesUsed} + ${bytes}` })
      .where(eq(appState.id, APP_STATE_ID));

    await this.warnIfNearBudget();
  }

  /**
   * Bounds how many times a part URL may be re-minted (§2.6.4 step 3).
   *
   * Retries are legitimate — a part PUT can fail on a flaky connection and the
   * whole uploader is built around retrying it — so this is a budget, not a ban.
   * What it forbids is an unbounded loop: each mint is another 15-minute window
   * in which 8 MiB can be pushed at a part number we have already accounted for.
   *
   * The counts live on the reservation row rather than in memory because the
   * reservation is exactly the upload's lifetime, and because a process restart
   * must not hand out a fresh budget.
   */
  async recordPartMints(videoId: string, partNumbers: readonly number[]): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [reservation] = await tx
        .select()
        .from(uploadReservations)
        .where(eq(uploadReservations.videoId, videoId))
        .for('update');

      if (!reservation) {
        throw new ForbiddenException({
          error: 'upload_not_reserved',
          message: 'This upload is no longer reserved. Start it again.',
        });
      }

      const mints = { ...reservation.partMints };
      const exhausted = partNumbers.filter(
        (partNumber) => (mints[String(partNumber)] ?? 0) >= QUOTAS.maxPartUrlMints,
      );

      /**
       * All or nothing. Minting the parts that still have budget and quietly
       * dropping the rest would hand the uploader a short array it has no way to
       * interpret — it asked for six URLs and got four, with no signal about
       * which two are gone for good. A refusal it can surface beats a partial
       * success it cannot.
       */
      if (exhausted.length > 0) {
        throw new ForbiddenException({
          error: 'part_mints_exhausted',
          message: `Part(s) ${exhausted.join(', ')} have been retried too many times. Start the upload again.`,
        });
      }

      for (const partNumber of partNumbers) {
        mints[String(partNumber)] = (mints[String(partNumber)] ?? 0) + 1;
      }

      await tx
        .update(uploadReservations)
        .set({ partMints: mints })
        .where(eq(uploadReservations.videoId, videoId));
    });
  }

  /** Everything `/system/storage` and the jobs need, in one read. */
  async state(): Promise<LedgerState> {
    const [state] = await this.db
      .select()
      .from(appState)
      .where(eq(appState.id, APP_STATE_ID))
      .limit(1);

    if (!state) {
      throw new ServiceUnavailableException({
        error: 'storage_paused',
        message: 'The storage ledger is unavailable.',
      });
    }

    return {
      storageBytesUsed: state.storageBytesUsed,
      storageBytesReserved: state.storageBytesReserved,
      uploadsEnabled: state.uploadsEnabled,
      uploadsDisabledReason: state.uploadsDisabledReason,
      uploadsDisabledAt: state.uploadsDisabledAt,
      lastReconciledAt: state.lastReconciledAt,
      reconciledBytes: state.reconciledBytes,
      reconcileDriftBytes: state.reconcileDriftBytes,
      budgetBytes: this.budgetBytes,
    };
  }

  /**
   * The kill switch (§2.6.4 step 6).
   *
   * Turning it off stops **new bytes** and nothing else — recording, playback,
   * playback and sharing keep working. That distinction is the whole design:
   * the site does not go down, it stops accepting uploads.
   */
  async setUploadsEnabled(enabled: boolean, reason: 'storage_full' | 'manual'): Promise<void> {
    await this.db
      .update(appState)
      .set({
        uploadsEnabled: enabled,
        uploadsDisabledReason: enabled ? null : reason,
        uploadsDisabledAt: enabled ? null : new Date(),
      })
      .where(eq(appState.id, APP_STATE_ID));

    this.logger[enabled ? 'log' : 'warn'](
      enabled ? 'Uploads re-enabled' : `Uploads disabled (${reason})`,
    );
  }

  /** Reservations whose hour is up. The sweeper aborts their multipart uploads. */
  async findExpiredReservations(now = new Date()): Promise<{ videoId: string; bytes: number }[]> {
    return this.db
      .select({ videoId: uploadReservations.videoId, bytes: uploadReservations.bytes })
      .from(uploadReservations)
      .where(lt(uploadReservations.expiresAt, now));
  }

  /**
   * Rebuilds the ledger from the video rows that are actually there (§15.3
   * "Reconcile"), and re-derives the reserved counter from the reservations that
   * have not expired. Returns the ledger as it now stands.
   *
   * This is the *inner* reconcile: it makes the ledger agree with our own
   * database. The outer one, which makes it agree with the bucket, lives in the
   * jobs module and deliberately does not share code with it.
   */
  async rebuildFromRows(): Promise<{ usedBytes: number; reservedBytes: number }> {
    return this.db.transaction(async (tx) => {
      await tx.select().from(appState).where(eq(appState.id, APP_STATE_ID)).for('update');

      const [used] = await tx
        .select({ total: sum(videos.sizeBytes) })
        .from(videos)
        .where(eq(videos.status, 'ready'));

      /**
       * Avatars are objects in the same bucket, so they are rows in the same
       * total. Leaving them out would make every reconcile report their combined
       * size as drift between the ledger and the bucket — permanent, growing with
       * the user count, and indistinguishable from the unaccounted bytes that
       * drift is there to detect.
       */
      const [avatars] = await tx.select({ total: sum(userProfile.avatarBytes) }).from(userProfile);

      const [reserved] = await tx
        .select({ total: sum(uploadReservations.bytes) })
        .from(uploadReservations)
        .where(gt(uploadReservations.expiresAt, new Date()));

      // Postgres `SUM` on a bigint column comes back as a numeric string, and as
      // NULL rather than 0 when it summed no rows.
      const usedBytes = Number(used?.total ?? 0) + Number(avatars?.total ?? 0);
      const reservedBytes = Number(reserved?.total ?? 0);

      await tx
        .update(appState)
        .set({ storageBytesUsed: usedBytes, storageBytesReserved: reservedBytes })
        .where(eq(appState.id, APP_STATE_ID));

      return { usedBytes, reservedBytes };
    });
  }

  /** Writes what the outer reconcile found, and trips the switch if it must. */
  async recordReconcile(actualBytes: number, ledgerBytes: number): Promise<void> {
    const drift = actualBytes - ledgerBytes;

    await this.db
      .update(appState)
      .set({
        lastReconciledAt: new Date(),
        reconciledBytes: actualBytes,
        reconcileDriftBytes: drift,
      })
      .where(eq(appState.id, APP_STATE_ID));

    if (isOverTripRatio(actualBytes, this.budgetBytes, this.tripRatio)) {
      this.logger.error(
        `Bucket holds ${actualBytes} bytes, at or past the trip line of ` +
          `${Math.round(this.budgetBytes * this.tripRatio)} — disabling uploads`,
      );
      await this.trip();
    }
  }

  /**
   * Re-enables uploads once occupancy has genuinely fallen back under the trip
   * line. Only ever undoes an automatic trip: a `manual` pause is a human
   * decision and a job does not get to overrule it.
   */
  async maybeUntrip(): Promise<void> {
    const state = await this.state();
    if (state.uploadsEnabled || state.uploadsDisabledReason !== 'storage_full') return;

    /**
     * Measured against the **bucket**, not just the ledger.
     *
     * `recordReconcile` trips on the bucket's number precisely because the
     * ledger can be wrong, so an untrip that consulted only the ledger would
     * undo it under positive drift — bucket holding more than the rows account
     * for — and the reconcile job would trip the switch and lift it again three
     * lines later. The kill switch would then never hold in the one case it
     * exists for. `reconciledBytes` is written immediately before this runs, so
     * taking the larger of the two costs nothing in the healthy case.
     */
    const occupancy = Math.max(state.storageBytesUsed, state.reconciledBytes ?? 0);
    if (isOverTripRatio(occupancy, this.budgetBytes, this.tripRatio)) return;

    await this.setUploadsEnabled(true, 'storage_full');
  }

  /**
   * Pulls the automatic kill switch — unless a human has already pulled theirs.
   *
   * Relabelling a `manual` pause as `storage_full` would not merely lose the
   * reason: it would hand `maybeUntrip()` a pause it believes it owns, and an
   * operator's deliberate stop would be undone by a job six hours later. Any
   * existing pause is left exactly as it is, which also keeps
   * `uploadsDisabledAt` reading as when uploads actually stopped rather than
   * when the last job noticed.
   */
  private async trip(): Promise<void> {
    const state = await this.state();
    if (!state.uploadsEnabled) return;

    this.errors.captureMessage('Storage budget reached the automatic upload stop', {
      feature: 'storage',
      operation: 'budget_trip',
      level: 'warning',
    });
    await this.setUploadsEnabled(false, 'storage_full');
  }

  private reservationExpiry(): Date {
    return new Date(Date.now() + QUOTAS.reservationTtlSec * 1000);
  }

  private async warnIfNearBudget(): Promise<void> {
    const state = await this.state();
    if (!isOverWarnRatio(state.storageBytesUsed, this.budgetBytes, this.warnRatio)) return;

    this.logger.warn(
      `Storage at ${state.storageBytesUsed} of ${this.budgetBytes} bytes ` +
        `(warn ratio ${this.warnRatio}) — uploads pause at ${this.tripRatio}`,
    );

    if (isOverTripRatio(state.storageBytesUsed, this.budgetBytes, this.tripRatio)) {
      await this.trip();
    }
  }
}

function toAdmissionException(reason: 'storage_paused' | 'storage_full' | 'video_too_large') {
  switch (reason) {
    case 'storage_paused':
      /**
       * 503, not 507. The two are the pair the web app branches on (§16): 507
       * means "the budget would be exceeded", 503 means "the switch is off" —
       * which may be a human's decision rather than a full disk, and is
       * therefore a different message and a different fix.
       */
      return new ServiceUnavailableException({
        error: 'storage_paused',
        message: 'New uploads are paused.',
      });
    case 'storage_full':
      return new InsufficientStorageException(
        'Storage is full — new recordings are paused.',
        'storage_full',
      );
    case 'video_too_large':
      return new PayloadTooLargeException({
        error: 'video_too_large',
        message: `A recording may not exceed ${QUOTAS.maxVideoBytes} bytes.`,
      });
  }
}

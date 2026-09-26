import { randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Database } from '../db/database.module';
import * as schema from '../db/schema';
import { StorageGovernorService } from './storage-governor.service';

/**
 * The concurrency test §21 asks for, against a real Postgres.
 *
 * **Why not Testcontainers:** it needs a Docker daemon, and there is none on the
 * machine this was written on or in the free CI
 * this project targets. A test that cannot run is worse than no test — it reads
 * as coverage while asserting nothing. So this runs against whatever
 * `TEST_DATABASE_URL` points at (the dev Neon project is fine) and **skips
 * loudly** when it is unset.
 *
 * **Why an isolated schema.** The thing under test is `SELECT ... FOR UPDATE` on
 * a singleton row, so it needs its own singleton — running against the shared
 * `public` ledger would corrupt the real one and make the assertions depend on
 * whatever else had been uploaded. Every connection in the pool gets
 * `search_path` set to a throwaway schema, which is what makes Drizzle's
 * unqualified table names resolve here instead. The schema is dropped at the
 * end, so a failed run leaves nothing behind but an empty namespace.
 *
 * **Why it connects to the *unpooled* endpoint**, and this cost an hour: the app
 * points `DATABASE_URL` at Neon's `-pooler` host, which is PgBouncer in
 * transaction mode. There, a session-level `SET search_path` issued outside a
 * transaction does not survive to the next one — the server connection goes back
 * to the pool in between — so the governor's queries silently resolved against
 * `public` and this suite quietly ran against the real ledger. Passing
 * `options=-c search_path=…` instead is refused outright by the pooler
 * (`08P01 unsupported startup parameter`). Only the direct host does both.
 *
 * That is a test-harness problem rather than an application one: the governor's
 * own `FOR UPDATE` reads are *inside* transactions, which transaction pooling
 * keeps on one server connection start to finish (see `database.module.ts`).
 *
 * `videos` is a stub with only the columns `rebuildFromRows` reads. The
 * governor's real dependency is on those four columns, not on the whole table,
 * and mirroring 30 columns to prove it would test the mirror.
 *
 *     TEST_DATABASE_URL='postgres://…' npm test -- storage-governor.integration
 */
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const describeIfDb = TEST_DATABASE_URL ? describe : describe.skip;

/** Neon names the pooled endpoint `<id>-pooler.<region>`; the direct one drops it. */
function unpooled(url: string): string {
  const parsed = new URL(url);
  parsed.hostname = parsed.hostname.replace('-pooler', '');
  return parsed.toString();
}

const MIB = 1024 * 1024;

describeIfDb('StorageGovernorService (real Postgres)', () => {
  const testSchema = `governor_test_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  let pool: Pool;
  let db: Database;

  /** Small numbers, so "how many fit" is countable by hand. */
  const BUDGET = 100 * MIB;
  const VIDEO_BYTES = 30 * MIB;
  const FITS = Math.floor(BUDGET / VIDEO_BYTES); // 3

  const governorWith = (budgetBytes = BUDGET) =>
    new StorageGovernorService(db, {
      get: (key: string) =>
        ({
          GLOBAL_STORAGE_BUDGET_BYTES: budgetBytes,
          STORAGE_WARN_RATIO: 0.8,
          STORAGE_TRIP_RATIO: 1.0,
        })[key],
    } as unknown as ConfigService<never, true>);

  beforeAll(async () => {
    const connectionString = unpooled(TEST_DATABASE_URL!);

    // The schema has to exist before any pooled connection asks for it in its
    // startup packet, so it is created on a throwaway connection first.
    const bootstrap = new Pool({ connectionString, max: 1 });
    await bootstrap.query(`CREATE SCHEMA IF NOT EXISTS ${testSchema}`);
    await bootstrap.end();

    pool = new Pool({
      connectionString,
      max: 10,
      options: `-c search_path=${testSchema},public`,
    });

    const setup = await pool.connect();
    try {
      await setup.query(`
        CREATE TABLE app_state (
          id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
          storage_bytes_used bigint NOT NULL DEFAULT 0,
          storage_bytes_reserved bigint NOT NULL DEFAULT 0,
          uploads_enabled boolean NOT NULL DEFAULT true,
          uploads_disabled_reason varchar(40),
          uploads_disabled_at timestamptz,
          last_reconciled_at timestamptz,
          reconciled_bytes bigint,
          reconcile_drift_bytes bigint
        );
        CREATE TABLE videos (
          id uuid PRIMARY KEY,
          size_bytes bigint NOT NULL DEFAULT 0,
          status text NOT NULL DEFAULT 'draft',
          deleted_at timestamptz
        );
        CREATE TABLE upload_reservations (
          video_id uuid PRIMARY KEY REFERENCES videos(id) ON DELETE CASCADE,
          bytes bigint NOT NULL,
          expires_at timestamptz NOT NULL,
          part_mints jsonb NOT NULL DEFAULT '{}'::jsonb,
          created_at timestamptz NOT NULL DEFAULT now()
        );
      `);
    } finally {
      setup.release();
    }

    db = drizzle(pool, { schema, casing: 'snake_case' });
  }, 60_000);

  afterAll(async () => {
    if (!pool) return;
    await pool.query(`DROP SCHEMA IF EXISTS ${testSchema} CASCADE`);
    await pool.end();
  }, 60_000);

  beforeEach(async () => {
    // Schema-qualified deliberately. If `search_path` were ever wrong, an
    // unqualified TRUNCATE here would empty the real `videos` table — the
    // failure mode this harness already tripped over once.
    await pool.query(`TRUNCATE ${testSchema}.upload_reservations, ${testSchema}.videos`);
    await pool.query(`DELETE FROM ${testSchema}.app_state`);
    await pool.query(`INSERT INTO ${testSchema}.app_state (id) VALUES (1)`);
  });

  /** Reservations are FK-bound to a video, so each candidate needs a row. */
  const seedVideos = async (count: number, bytes = VIDEO_BYTES): Promise<string[]> => {
    const ids = Array.from({ length: count }, () => randomUUID());
    for (const id of ids) {
      await pool.query(`INSERT INTO ${testSchema}.videos (id, size_bytes) VALUES ($1, $2)`, [
        id,
        bytes,
      ]);
    }
    return ids;
  };

  const ledger = async () => {
    const { rows } = await pool.query<{ used: string; reserved: string }>(
      `SELECT storage_bytes_used AS used, storage_bytes_reserved AS reserved FROM ${testSchema}.app_state WHERE id = 1`,
    );
    return { used: Number(rows[0].used), reserved: Number(rows[0].reserved) };
  };

  /**
   * The race the whole design exists to prevent (§2.6.4 step 2, §21).
   *
   * Post-hoc accounting loses here: six inits arrive together, each reads "0
   * used, room for 100 MiB", each admits 30 MiB, and the bucket ends up 80 MiB
   * over a budget every single request believed it was respecting. The `FOR
   * UPDATE` on the singleton row is what serialises them; the reservation is
   * what makes the serialisation mean something.
   */
  it('admits only as many concurrent uploads as the budget holds', async () => {
    const governor = governorWith();
    const ids = await seedVideos(6);

    const results = await Promise.allSettled(ids.map((id) => governor.admit(id, VIDEO_BYTES)));

    const admitted = results.filter((r) => r.status === 'fulfilled');
    const refused = results.filter((r) => r.status === 'rejected');

    expect(admitted).toHaveLength(FITS);
    expect(refused).toHaveLength(6 - FITS);
    for (const failure of refused) {
      expect(failure.reason).toMatchObject({ status: 507 });
    }

    expect(await ledger()).toEqual({ used: 0, reserved: FITS * VIDEO_BYTES });

    const { rows } = await pool.query<{ count: string }>(
      `SELECT COUNT(*) AS count FROM ${testSchema}.upload_reservations`,
    );
    expect(Number(rows[0].count)).toBe(FITS);
  }, 60_000);

  it('reserves once for a video whose init is retried, and refreshes its expiry', async () => {
    const governor = governorWith();
    const [id] = await seedVideos(1);

    await governor.admit(id, VIDEO_BYTES);
    const first = await pool.query<{ expires_at: Date }>(
      `SELECT expires_at FROM ${testSchema}.upload_reservations WHERE video_id = $1`,
      [id],
    );

    await new Promise((resolve) => setTimeout(resolve, 20));
    await governor.admit(id, VIDEO_BYTES);

    // A retried init must not double-count itself out of the budget.
    expect(await ledger()).toEqual({ used: 0, reserved: VIDEO_BYTES });

    const second = await pool.query<{ expires_at: Date }>(
      `SELECT expires_at FROM ${testSchema}.upload_reservations WHERE video_id = $1`,
      [id],
    );
    expect(second.rows[0].expires_at.getTime()).toBeGreaterThan(first.rows[0].expires_at.getTime());
  }, 30_000);

  it('converts a reservation into occupancy at the verified size, not the declared one', async () => {
    const governor = governorWith();
    const [id] = await seedVideos(1);

    await governor.admit(id, VIDEO_BYTES);
    // What HeadObject reported: smaller than the client claimed.
    await governor.commit(id, 21 * MIB);

    expect(await ledger()).toEqual({ used: 21 * MIB, reserved: 0 });
    const { rows } = await pool.query(
      `SELECT 1 FROM ${testSchema}.upload_reservations WHERE video_id = $1`,
      [id],
    );
    expect(rows).toHaveLength(0);
  }, 30_000);

  it('does not credit a completed upload after deletion was marked', async () => {
    const governor = governorWith();
    const [id] = await seedVideos(1);
    await governor.admit(id, VIDEO_BYTES);
    await pool.query(`UPDATE ${testSchema}.videos SET deleted_at = now() WHERE id = $1`, [id]);

    await expect(governor.commit(id, VIDEO_BYTES)).resolves.toBe(false);
    expect(await ledger()).toEqual({ used: 0, reserved: VIDEO_BYTES });
  }, 30_000);

  it('gives the bytes back on abort and frees the budget for the next upload', async () => {
    const governor = governorWith();
    const ids = await seedVideos(4);

    await Promise.allSettled(ids.slice(0, 3).map((id) => governor.admit(id, VIDEO_BYTES)));
    expect(await ledger()).toEqual({ used: 0, reserved: 3 * VIDEO_BYTES });

    // Full, so the fourth is refused...
    await expect(governor.admit(ids[3], VIDEO_BYTES)).rejects.toMatchObject({ status: 507 });

    // ...until one of the three releases, which is the whole reason a leaked
    // reservation is described as a self-inflicted outage (§5.9).
    await governor.release(ids[0]);
    expect(await ledger()).toEqual({ used: 0, reserved: 2 * VIDEO_BYTES });
    await expect(governor.admit(ids[3], VIDEO_BYTES)).resolves.toBeUndefined();
  }, 30_000);

  it('never drives the reserved counter negative when a sweep and a commit race', async () => {
    const governor = governorWith();
    const [id] = await seedVideos(1);

    await governor.admit(id, VIDEO_BYTES);
    await governor.release(id); // the sweeper got there first
    await governor.commit(id, VIDEO_BYTES); // ...and the upload completed anyway

    // Used is credited, reserved floors at zero. A negative reserved count would
    // read as free budget that does not exist — the one direction of drift this
    // system must not have.
    expect(await ledger()).toEqual({ used: VIDEO_BYTES, reserved: 0 });
  }, 30_000);

  it('refuses everything while the kill switch is off', async () => {
    const governor = governorWith();
    const [id] = await seedVideos(1);

    await governor.setUploadsEnabled(false, 'manual');
    await expect(governor.admit(id, VIDEO_BYTES)).rejects.toMatchObject({ status: 503 });

    await governor.setUploadsEnabled(true, 'manual');
    await expect(governor.admit(id, VIDEO_BYTES)).resolves.toBeUndefined();
  }, 30_000);

  /**
   * §20's Phase 2 acceptance criterion, verbatim: "setting
   * `GLOBAL_STORAGE_BUDGET_BYTES` to a few MB makes the next upload fail with
   * `507 storage_full` **before any bytes leave the browser**".
   */
  it('refuses at a shrunken budget with 507 storage_full', async () => {
    const governor = governorWith(4 * MIB);
    const [id] = await seedVideos(1);

    await expect(governor.admit(id, VIDEO_BYTES)).rejects.toMatchObject({
      status: 507,
      response: { error: 'storage_full' },
    });
    expect(await ledger()).toEqual({ used: 0, reserved: 0 });
  }, 30_000);

  it('bounds how many times one part may be re-minted', async () => {
    const governor = governorWith();
    const [id] = await seedVideos(1);
    await governor.admit(id, VIDEO_BYTES);

    // Three mints of part 1 are legitimate retries; the fourth is a loop.
    await governor.recordPartMints(id, [1, 2]);
    await governor.recordPartMints(id, [1]);
    await governor.recordPartMints(id, [1]);

    await expect(governor.recordPartMints(id, [1])).rejects.toMatchObject({ status: 403 });

    // All-or-nothing: part 2 still had budget, but the batch is refused whole
    // rather than silently returning a short array.
    await expect(governor.recordPartMints(id, [1, 2])).rejects.toMatchObject({ status: 403 });
    await expect(governor.recordPartMints(id, [2])).resolves.toBeUndefined();
  }, 30_000);

  it('rebuilds the ledger from the rows that are actually there', async () => {
    const governor = governorWith();
    const [ready, draft] = await seedVideos(2);

    await pool.query(
      `UPDATE ${testSchema}.videos SET status = 'ready', size_bytes = $2 WHERE id = $1`,
      [ready, 12 * MIB],
    );
    await governor.admit(draft, VIDEO_BYTES);
    // A ledger that has drifted for any reason — a missed decrement, a crash.
    await pool.query(
      `UPDATE ${testSchema}.app_state SET storage_bytes_used = 999999999 WHERE id = 1`,
    );

    const rebuilt = await governor.rebuildFromRows();

    expect(rebuilt.usedBytes).toBe(12 * MIB);
    expect(rebuilt.reservedBytes).toBe(VIDEO_BYTES);
    expect(await ledger()).toEqual({ used: 12 * MIB, reserved: VIDEO_BYTES });
  }, 30_000);

  it('trips the switch when the bucket itself says the budget is gone', async () => {
    const governor = governorWith();

    // The outer reconcile's authority: what the bucket reports outranks the
    // ledger, so this trips even though `storage_bytes_used` reads zero.
    await governor.recordReconcile(BUDGET + MIB, 0);

    const state = await governor.state();
    expect(state.uploadsEnabled).toBe(false);
    expect(state.uploadsDisabledReason).toBe('storage_full');
    expect(state.reconcileDriftBytes).toBe(BUDGET + MIB);
  }, 30_000);

  it('lifts an automatic pause once occupancy falls back', async () => {
    const governor = governorWith();

    await governor.recordReconcile(BUDGET + MIB, 0);
    expect((await governor.state()).uploadsEnabled).toBe(false);

    // Occupancy has genuinely fallen: the bucket agrees, not just the ledger.
    await governor.recordReconcile(MIB, MIB);
    await governor.maybeUntrip();

    expect((await governor.state()).uploadsEnabled).toBe(true);
  }, 30_000);

  /**
   * The reconcile job trips on the bucket's number and then calls `maybeUntrip`
   * a few lines later. An untrip that consulted only the ledger would undo the
   * trip in the same run whenever the two disagree — which is the one case the
   * kill switch exists for.
   */
  it('does not lift a pause the bucket still justifies, whatever the ledger says', async () => {
    const governor = governorWith();

    await governor.recordReconcile(BUDGET + MIB, 0);
    await governor.maybeUntrip();

    expect((await governor.state()).uploadsEnabled).toBe(false);
  }, 30_000);

  it('never lifts, or relabels, a manual pause', async () => {
    const governor = governorWith();

    await governor.setUploadsEnabled(false, 'manual');

    // A trip on top of a manual pause must leave the reason alone: relabelling
    // it `storage_full` would make the next untrip believe it owns this pause.
    await governor.recordReconcile(BUDGET + MIB, 0);
    expect((await governor.state()).uploadsDisabledReason).toBe('manual');

    await governor.recordReconcile(0, 0);
    await governor.maybeUntrip();

    const state = await governor.state();
    expect(state.uploadsEnabled).toBe(false);
    expect(state.uploadsDisabledReason).toBe('manual');
  }, 30_000);
});

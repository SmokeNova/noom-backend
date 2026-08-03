import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { videos } from './videos';

/**
 * Global storage ledger and upload kill switch (§2.6.4, §5.9).
 *
 * Singleton by construction — a `CHECK (id = 1)` added in the migration — so
 * `SELECT ... FOR UPDATE` on this one row serializes every admission decision
 * in the system. That is the point: correctness under concurrency beats
 * throughput when the write rate is a handful per day.
 */
/**
 * The only `app_state.id` there can be. Reads name the row they want instead of
 * taking whichever one comes back first — the governor's `FOR UPDATE` read will
 * carry the same predicate.
 */
export const APP_STATE_ID = 1;

export const appState = pgTable('app_state', {
  id: integer('id').primaryKey().default(APP_STATE_ID),

  /** Bytes we believe are stored — written only from verified HeadObject sizes. */
  storageBytesUsed: bigint('storage_bytes_used', { mode: 'number' }).notNull().default(0),
  /** Bytes promised to in-flight uploads; this is what kills the concurrent-init race. */
  storageBytesReserved: bigint('storage_bytes_reserved', { mode: 'number' }).notNull().default(0),

  uploadsEnabled: boolean('uploads_enabled').notNull().default(true),
  uploadsDisabledReason: varchar('uploads_disabled_reason', { length: 40 }), // storage_full|manual
  uploadsDisabledAt: timestamp('uploads_disabled_at', { withTimezone: true }),

  /** Last nightly reconcile against the bucket's real size (§2.6.4 step 5). */
  lastReconciledAt: timestamp('last_reconciled_at', { withTimezone: true }),
  reconciledBytes: bigint('reconciled_bytes', { mode: 'number' }),
  reconcileDriftBytes: bigint('reconcile_drift_bytes', { mode: 'number' }),
});

/**
 * One row per in-flight upload. Created in the same transaction as the
 * `storageBytesReserved` increment and destroyed in the same transaction as
 * either a `storageBytesUsed` increment (complete) or a plain release (abort,
 * expiry). A leaked reservation is a self-inflicted outage — it consumes budget
 * that no object occupies — hence the sweeper in §15.3.
 */
export const uploadReservations = pgTable(
  'upload_reservations',
  {
    videoId: uuid('video_id')
      .primaryKey()
      .references(() => videos.id, { onDelete: 'cascade' }),
    bytes: bigint('bytes', { mode: 'number' }).notNull(), // declared size at upload/init
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    /**
     * `{ "<partNumber>": timesMinted }` — the per-part mint budget from §2.6.4
     * step 3. Every presigned part URL is another 15-minute window in which
     * 8 MiB can be pushed at that part number, so re-minting has to be bounded
     * at `QUOTAS.maxPartUrlMints`.
     *
     * It lives here rather than in a `Map` in the process for two reasons: the
     * reservation row is *exactly* the upload's lifetime, so the counts are
     * cleaned up by the same delete that releases the bytes; and a restart must
     * not hand a client a fresh budget.
     */
    partMints: jsonb('part_mints').$type<Record<string, number>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('upload_reservations_expires_idx').on(t.expiresAt)],
);

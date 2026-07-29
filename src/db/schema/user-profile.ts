import { bigint, integer, pgTable, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { user } from './auth';

/**
 * App-owned user columns, kept out of Better Auth's `user` table so upgrades
 * stay clean (§5.2).
 *
 * `videoCount` / `storageBytes` are denormalized quota counters. They are only
 * ever written inside the same transaction as the row they describe, and the
 * nightly reconcile job recomputes them from source (§15.3).
 */
export const userProfile = pgTable('user_profile', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  displayName: varchar('display_name', { length: 80 }),
  avatarUrl: text('avatar_url'),
  videoCount: integer('video_count').notNull().default(0),
  storageBytes: bigint('storage_bytes', { mode: 'number' }).notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

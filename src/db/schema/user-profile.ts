import { bigint, integer, pgTable, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { visibility } from './enums';

/**
 * App-owned user columns, kept out of Better Auth's `user` table so upgrades
 * stay clean (§5.2).
 *
 * One row per user, created by the `databaseHooks.user.create.after` hook in
 * `auth/auth.config.ts` and re-asserted on every read — see
 * `users/user-profile.repository.ts` for why both.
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

  /**
   * What onboarding collects. These are preferences, not identity: nothing
   * authorizes on them, so they are free-form within a length bound.
   */
  role: varchar('role', { length: 40 }),
  workspaceName: varchar('workspace_name', { length: 80 }),
  /** Seeds `videos.visibility` on a new recording; changeable per video. */
  defaultVisibility: visibility('default_visibility').notNull().default('private'),

  /**
   * Null until the user finishes onboarding. A timestamp rather than a boolean
   * because "when" is strictly more information than "whether", costs the same
   * eight bytes, and answers "did this account ever get through the flow, and
   * when did it change" without a second column.
   *
   * This is the column that stops a returning user being sent back through
   * onboarding on every sign-in.
   */
  onboardingCompletedAt: timestamp('onboarding_completed_at', { withTimezone: true }),

  videoCount: integer('video_count').notNull().default(0),
  storageBytes: bigint('storage_bytes', { mode: 'number' }).notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

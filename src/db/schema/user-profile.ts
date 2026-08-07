import { bigint, boolean, integer, pgTable, text, timestamp, varchar } from 'drizzle-orm/pg-core';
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

  /**
   * The **object key** of this account's profile picture, not a URL.
   *
   * It was `avatar_url` and nothing ever wrote it. A stored URL would be either a
   * presigned one — which expires, so the column would be wrong within hours — or
   * a public one, which this bucket does not have and must not grow. The key is
   * the durable fact; `GET /me` signs it on the way out, exactly as the library
   * does for a video's thumbnail.
   *
   * Null means "no picture", and the app renders initials.
   */
  avatarKey: text('avatar_key'),
  /**
   * The verified size of the object `avatarKey` points at, from `HeadObject`.
   *
   * It exists so avatars are *in* the global byte ledger rather than beside it.
   * Without it, `rebuildFromRows` — which sums video rows — would set the ledger
   * to a number the bucket disagrees with by the size of every profile picture,
   * and the reconcile job would report that as drift forever (§2.6.4 step 5).
   * Small bytes, but silent drift in the one meter that stands between this
   * project and a bill is not a thing to accept.
   */
  avatarBytes: integer('avatar_bytes').notNull().default(0),

  /**
   * What onboarding collects. These are preferences, not identity: nothing
   * authorizes on them, so they are free-form within a length bound.
   */
  role: varchar('role', { length: 40 }),
  /** Seeds `videos.visibility` on a new recording; changeable per video. */
  defaultVisibility: visibility('default_visibility').notNull().default('private'),
  /**
   * Whether a new recording gets a transcript without being asked (§12).
   *
   * A *default*, not a permission: it decides whether the save step extracts
   * audio and asks for a transcript on its own, and the owner can still
   * generate or delete one by hand on any video afterwards. Collected by the
   * last onboarding step and changeable in Settings.
   *
   * Defaults to **true** because the feature costs the user nothing — the API
   * key is the project's, the free tier absorbs it, and the transcript is the
   * reason most people would want the search box to work. The opposite default
   * would leave the library's best feature switched off for everyone who never
   * opened Settings.
   */
  transcriptsEnabled: boolean('transcripts_enabled').notNull().default(true),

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

  /**
   * How many transcripts this account has ever had generated. **Monotonic — it
   * is never decremented**, and that is the entire reason it is a column rather
   * than a `count(*)`.
   *
   * `videoCount` above is a refundable allowance: delete a recording and the
   * slot comes back, because what it is rationing is *stored bytes*, which the
   * deletion actually returns. A transcript rations something already spent —
   * the model call, against a free tier denominated in requests per day. The
   * bill was paid when the audio went out; deleting the row afterwards does not
   * un-call the API, and a `count(*)` over `transcripts` would hand the credit
   * back and make the cap trivially bypassable by delete-then-regenerate.
   *
   * So this counts *generations*, not transcripts. A regenerate costs one, and
   * the UI says so before it asks.
   */
  transcriptCount: integer('transcript_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

import { index, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { videos } from './videos';
import { accessRole } from './enums';

/**
 * Share-with-specific-people grants (§9.3), as **per-recipient invite tokens**.
 *
 * The plan's original design resolved a grant against the recipient's email
 * address on sign-in, and carried its own 2026-08-01 amendment saying that must
 * not ship: with email verification switched off (§7.2.1) `user.email` is
 * self-asserted, so anyone could register `someone-else@company.com` and claim
 * every grant issued to it. The amendment named two unblocks and Phase 4 had to
 * pick one — an email provider, or unguessable per-recipient invite links.
 *
 * **This is the second.** `token` is the credential, not the address: 22 chars
 * of the same alphabet the video slug uses (~132 bits), minted here, delivered
 * by the owner over whatever channel they like, and **bound to the first
 * signed-in account that opens it** (`userId` + `claimedAt`). Access is then
 * decided by `user_id`, never by `email`, so an unverified address grants
 * nothing.
 *
 * `email` survives as a **label**. The owner types it to remember who a link was
 * for, and the access list renders it — but nothing authorises on it, and the
 * unique index over `(videoId, email)` is there to stop the owner minting two
 * links for the same person by accident, not to make the address meaningful.
 * Stored lowercased; the service enforces that, the index depends on it.
 */
export const videoAccess = pgTable(
  'video_access',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    videoId: uuid('video_id')
      .notNull()
      .references(() => videos.id, { onDelete: 'cascade' }),
    /** A label for the owner, never a credential. See the note above. */
    email: varchar('email', { length: 254 }).notNull(),
    /** The invite credential. Unique across all videos, so it is a lookup key. */
    token: varchar('token', { length: 22 }).notNull().unique(),
    /** Set when the invite is claimed — this is what access is decided on. */
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    claimedAt: timestamp('claimed_at', { withTimezone: true }),
    role: accessRole('role').notNull().default('commenter'),
    invitedBy: text('invited_by')
      .notNull()
      .references(() => user.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('video_access_unique_idx').on(t.videoId, t.email),
    index('video_access_email_idx').on(t.email),
    /** The guard's hot path: "does this signed-in user hold a grant here?" */
    index('video_access_user_idx').on(t.videoId, t.userId),
  ],
);

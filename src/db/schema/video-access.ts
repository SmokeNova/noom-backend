import { index, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { videos } from './videos';
import { accessRole } from './enums';

/**
 * Share-with-specific-emails grants (§9.3).
 *
 * Keyed on the **email**, not a user id, so you can invite someone who has not
 * signed up yet; `userId` is backfilled on their first login. Emails are stored
 * lowercased — the unique index depends on that being enforced in the service.
 */
export const videoAccess = pgTable(
  'video_access',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    videoId: uuid('video_id')
      .notNull()
      .references(() => videos.id, { onDelete: 'cascade' }),
    email: varchar('email', { length: 254 }).notNull(),
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    role: accessRole('role').notNull().default('commenter'),
    invitedBy: text('invited_by')
      .notNull()
      .references(() => user.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('video_access_unique_idx').on(t.videoId, t.email),
    index('video_access_email_idx').on(t.email),
  ],
);

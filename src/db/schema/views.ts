import { boolean, char, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { videos } from './videos';

export const videoViews = pgTable(
  'video_views',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    videoId: uuid('video_id')
      .notNull()
      .references(() => videos.id, { onDelete: 'cascade' }),
    viewerId: text('viewer_id').references(() => user.id, { onDelete: 'set null' }),
    /** Stable anonymous id from an httpOnly cookie — never an IP. */
    anonId: uuid('anon_id'),
    /** sha256(ip + daily rotating salt). Abuse investigation only, no raw PII. */
    ipHash: char('ip_hash', { length: 64 }),
    country: char('country', { length: 2 }),
    watchedMs: integer('watched_ms').notNull().default(0),
    maxPositionMs: integer('max_position_ms').notNull().default(0),
    completed: boolean('completed').notNull().default(false),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('video_views_video_idx').on(t.videoId, t.startedAt.desc()),
    // The dedupe window is enforced in the service layer, not by a constraint
    // (§11.2) — this index just makes the lookup cheap.
    index('video_views_dedupe_idx').on(t.videoId, t.viewerId, t.anonId, t.startedAt),
  ],
);

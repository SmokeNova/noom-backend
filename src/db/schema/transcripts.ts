import { jsonb, pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { videos } from './videos';

export type TranscriptSegment = {
  start: number;
  end: number;
  text: string;
  speaker?: string;
};

export type Chapter = { start: number; title: string };

/**
 * Segments live in JSONB because they are always read as a whole document and
 * never queried per-row; full-text search over the flat `text` column covers
 * the search use case (§5.8). The `search_vector` generated column and its GIN
 * index are added by a hand-written statement in the migration, since Drizzle
 * has no first-class generated-tsvector helper.
 */
export const transcripts = pgTable('transcripts', {
  videoId: uuid('video_id')
    .primaryKey()
    .references(() => videos.id, { onDelete: 'cascade' }),
  language: varchar('language', { length: 10 }),
  text: text('text').notNull(), // flat, for search + LLM input
  segments: jsonb('segments').$type<TranscriptSegment[]>().notNull(),
  chapters: jsonb('chapters').$type<Chapter[]>(),
  model: varchar('model', { length: 60 }),
  /**
   * Who asked for this transcript — provenance, not ownership.
   *
   * **`set null`, and the omission of it was a real bug.** §5.8 declares this
   * reference with no `onDelete`, which means `NO ACTION`: Postgres then refuses
   * to delete a `user` row while any transcript still names them, so deleting an
   * account failed outright the moment that account had generated one. Nothing
   * caught it before Phase 7 because nothing had ever written the column.
   *
   * Cascading would be wrong here in a subtler way than it looks. The transcript
   * belongs to the *video*, which cascades from its owner already; tying its
   * existence to the person who pressed the button as well would mean a
   * transcript could outlive its video or die before it, depending on which
   * foreign key ran first. Nulling records exactly what is true afterwards —
   * this transcript exists, and the account that generated it is gone.
   */
  generatedBy: text('generated_by').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

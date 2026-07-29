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
  generatedBy: text('generated_by').references(() => user.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

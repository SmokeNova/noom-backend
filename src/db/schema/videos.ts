import {
  bigint,
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { folders } from './folders';
import { transcriptStatus, videoStatus, visibility } from './enums';

export const videos = pgTable(
  'videos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /**
     * Public URL identifier — deliberately NOT the uuid, so published ids are
     * neither guessable nor enumerable. 22 chars of url-safe randomness.
     */
    slug: varchar('slug', { length: 22 }).notNull().unique(),

    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    folderId: uuid('folder_id').references(() => folders.id, { onDelete: 'set null' }),

    title: varchar('title', { length: 200 }).notNull().default('Untitled recording'),
    description: text('description'),

    status: videoStatus('status').notNull().default('draft'),
    visibility: visibility('visibility').notNull().default('link'),
    passwordHash: text('password_hash'), // argon2id, null = no password
    /**
     * Bumped whenever the password is set, changed or cleared. The access cookie
     * holds an HMAC of `videoId + passwordVersion` rather than the password, so
     * incrementing this revokes every cookie already handed out — which is what
     * makes "change the password" mean something to someone who already typed
     * the old one (§9.4).
     */
    passwordVersion: integer('password_version').notNull().default(0),
    allowComments: boolean('allow_comments').notNull().default(true),
    allowDownload: boolean('allow_download').notNull().default(false),
    expiresAt: timestamp('expires_at', { withTimezone: true }),

    // ── storage ────────────────────────────────────────────────────────────
    storageKey: text('storage_key').notNull(), // videos/{id}/source.mp4
    thumbnailKey: text('thumbnail_key'), // thumbs/{id}.jpg
    uploadId: text('upload_id'), // multipart id, cleared on complete

    // ── media metadata ─────────────────────────────────────────────────────
    mimeType: varchar('mime_type', { length: 60 }).notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull().default(0),
    durationMs: integer('duration_ms').notNull().default(0),
    width: integer('width'),
    height: integer('height'),
    recordingMode: varchar('recording_mode', { length: 20 }), // screen|window|tab
    hasAudio: boolean('has_audio').notNull().default(true),
    // `has_camera` was dropped in migration 0003. Recording is screen-only as of
    // 2026-08-02 (§6 preamble), so the column could only ever have held `false`,
    // and a column nothing can set is a question every future reader has to ask.

    // ── AI (§12) ───────────────────────────────────────────────────────────
    transcriptStatus: transcriptStatus('transcript_status').notNull().default('none'),
    /**
     * When the current `generating` run started, and null otherwise.
     *
     * Generation is an in-process background task on a single instance
     * (§15.3's reasoning applied to §12): a deploy or a crash mid-run leaves a
     * row saying `generating` with nothing behind it. §12.4 point 2 asks for a
     * ten-minute reset, and this column is what makes that decidable — the read
     * path compares against it and reports `failed`, so a stuck video is
     * retryable immediately rather than at the next sweep.
     */
    transcriptStartedAt: timestamp('transcript_started_at', { withTimezone: true }),
    /**
     * Why the last attempt failed, as a machine code the web app maps to a
     * sentence (`no_audio`, `too_large`, `provider_error`, `timed_out`,
     * `unusable_output`). A code and not a message: the provider's own error
     * strings are not ours to put in front of a user, and some of them quote
     * the request.
     */
    transcriptError: varchar('transcript_error', { length: 40 }),
    summary: text('summary'),
    aiTitleSuggested: varchar('ai_title_suggested', { length: 200 }),

    // ── denormalized counters ──────────────────────────────────────────────
    viewCount: integer('view_count').notNull().default(0),
    uniqueViewCount: integer('unique_view_count').notNull().default(0),
    commentCount: integer('comment_count').notNull().default(0),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    index('videos_owner_created_idx').on(t.ownerId, t.createdAt.desc()),
    index('videos_folder_idx').on(t.folderId),
    index('videos_status_idx').on(t.status),
  ],
);

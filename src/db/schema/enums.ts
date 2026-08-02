import { pgEnum } from 'drizzle-orm/pg-core';

export const videoStatus = pgEnum('video_status', [
  'draft', // row created, upload not finished
  'uploading', // multipart in progress
  'processing', // reserved for future server-side work
  'ready',
  'failed',
  'deleted', // soft-deleted, object purge pending
]);

export const visibility = pgEnum('visibility', [
  'private', // owner only
  'link', // anyone with the link (unlisted)
  'restricted', // only emails on the access list
]);

export const accessRole = pgEnum('access_role', ['viewer', 'commenter']);

export const transcriptStatus = pgEnum('transcript_status', [
  'none',
  'generating',
  'ready',
  'failed',
]);

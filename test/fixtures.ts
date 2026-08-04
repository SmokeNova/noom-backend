import type { SessionUser } from '../src/auth/auth.service';
import type { VideoRow } from '../src/videos/video.response';

/**
 * The two rows every service spec needs, in one place.
 *
 * They used to be copied into each spec, which was fine until a column was added
 * to `videos`: every copy became a compile error at once, and the fix was the
 * same edit three times. A column added to a shared factory is one edit, and —
 * more usefully — every spec picks up the new column's *default* rather than
 * whatever each author happened to think it should be.
 */
export const TEST_USER: SessionUser = {
  id: 'user_1',
  email: 'maya@example.com',
  name: 'Maya Kern',
  image: null,
  emailVerified: false,
};

export const TEST_VIDEO_ID = '7a3f2c8e-0000-4000-8000-000000000001';

/** A `ready`, link-visible video owned by `TEST_USER`. Override what matters. */
export function videoRow(over: Partial<VideoRow> = {}): VideoRow {
  return {
    id: TEST_VIDEO_ID,
    slug: 'slug0000000000000000aa',
    ownerId: TEST_USER.id,
    folderId: null,
    title: 'Untitled recording',
    description: null,
    status: 'ready',
    visibility: 'link',
    passwordHash: null,
    passwordVersion: 0,
    allowComments: true,
    allowDownload: false,
    expiresAt: null,
    storageKey: `videos/${TEST_VIDEO_ID}/source.mp4`,
    thumbnailKey: `thumbs/${TEST_VIDEO_ID}.jpg`,
    uploadId: null,
    mimeType: 'video/mp4',
    sizeBytes: 20 * 1024 * 1024,
    durationMs: 60_000,
    width: 1920,
    height: 1080,
    recordingMode: 'screen',
    hasAudio: true,
    transcriptStatus: 'none',
    transcriptStartedAt: null,
    transcriptError: null,
    summary: null,
    aiTitleSuggested: null,
    viewCount: 0,
    uniqueViewCount: 0,
    commentCount: 0,
    createdAt: new Date('2026-08-03T00:00:00Z'),
    updatedAt: new Date('2026-08-03T00:00:00Z'),
    deletedAt: null,
    ...over,
  };
}

export function profileRow(over: Record<string, unknown> = {}) {
  return {
    userId: TEST_USER.id,
    displayName: 'Maya',
    avatarUrl: null,
    role: null,
    workspaceName: null,
    defaultVisibility: 'link' as const,
    transcriptsEnabled: true,
    onboardingCompletedAt: new Date('2026-08-01T00:00:00Z'),
    videoCount: 0,
    storageBytes: 0,
    ...over,
  };
}

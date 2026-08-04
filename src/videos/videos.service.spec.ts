import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDatabase, queryResult } from '../../test/fake-db';
import { QUOTAS } from '../common/constants/quotas';
import {
  PLAYBACK_URL_TTL_RESTRICTED_SEC,
  PLAYBACK_URL_TTL_SEC,
} from '../storage/storage.constants';
import { VideosService } from './videos.service';
import type { VideoRow } from './video.response';

const USER = {
  id: 'user_1',
  email: 'maya@example.com',
  name: 'Maya',
  image: null,
  emailVerified: false,
};

const VIDEO_ID = '7a3f2c8e-0000-4000-8000-000000000001';

function videoRow(over: Partial<VideoRow> = {}): VideoRow {
  return {
    id: VIDEO_ID,
    slug: 'slug0000000000000000aa',
    ownerId: USER.id,
    folderId: null,
    title: 'Untitled recording',
    description: null,
    status: 'ready',
    visibility: 'link',
    passwordHash: null,
    allowComments: true,
    allowDownload: false,
    expiresAt: null,
    storageKey: `videos/${VIDEO_ID}/source.mp4`,
    thumbnailKey: `thumbs/${VIDEO_ID}.jpg`,
    uploadId: null,
    mimeType: 'video/mp4',
    sizeBytes: 20 * 1024 * 1024,
    durationMs: 60_000,
    width: 1920,
    height: 1080,
    recordingMode: 'screen',
    hasAudio: true,
    transcriptStatus: 'none',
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

function profileRow(over: Record<string, unknown> = {}) {
  return {
    userId: USER.id,
    displayName: 'Maya',
    avatarUrl: null,
    role: null,
    workspaceName: null,
    defaultVisibility: 'link' as const,
    onboardingCompletedAt: new Date('2026-08-01T00:00:00Z'),
    videoCount: 0,
    storageBytes: 0,
    ...over,
  };
}

function build() {
  const db = fakeDatabase();

  const storage = {
    signGetUrl: vi.fn((key: string) => Promise.resolve(`https://signed/${key}`)),
    delete: vi.fn().mockResolvedValue(undefined),
    abortMultipart: vi.fn().mockResolvedValue(undefined),
  };

  const governor = {
    recordDeletion: vi.fn().mockResolvedValue(undefined),
    release: vi.fn().mockResolvedValue(undefined),
  };

  const service = new VideosService(db.db, storage as never, governor as never);

  return { service, db, storage, governor };
}

describe('VideosService.getOwned', () => {
  it('signs a playback URL for a video that is actually there', async () => {
    const { service, db, storage } = build();
    db.select.mockReturnValueOnce(queryResult([videoRow()]));

    const video = await service.getOwned(USER, VIDEO_ID);

    expect(video.playbackUrl).toBe(`https://signed/videos/${VIDEO_ID}/source.mp4`);
    expect(storage.signGetUrl).toHaveBeenCalledWith(
      `videos/${VIDEO_ID}/source.mp4`,
      PLAYBACK_URL_TTL_SEC,
    );
  });

  /**
   * A signed URL for an object that was never assembled is a 404 from the
   * bucket wearing a `<video>` element's "no supported source" message. Null is
   * a state the page can explain; that is not.
   */
  it.each(['draft', 'uploading', 'failed'] as const)(
    'refuses to sign playback for a %s video',
    async (status) => {
      const { service, db, storage } = build();
      db.select.mockReturnValueOnce(queryResult([videoRow({ status, thumbnailKey: null })]));

      const video = await service.getOwned(USER, VIDEO_ID);

      expect(video.playbackUrl).toBeNull();
      expect(storage.signGetUrl).not.toHaveBeenCalled();
    },
  );

  /** The URL is a bearer token; the narrower the audience, the shorter it lives. */
  it('gives a restricted video the shorter TTL', async () => {
    const { service, db, storage } = build();
    db.select.mockReturnValueOnce(queryResult([videoRow({ visibility: 'restricted' })]));

    await service.getOwned(USER, VIDEO_ID);

    expect(storage.signGetUrl).toHaveBeenCalledWith(
      `videos/${VIDEO_ID}/source.mp4`,
      PLAYBACK_URL_TTL_RESTRICTED_SEC,
    );
  });

  it('404s for a video that is not this user’s', async () => {
    const { service, db } = build();
    db.select.mockReturnValueOnce(queryResult([]));

    await expect(service.getOwned(USER, VIDEO_ID)).rejects.toMatchObject({ status: 404 });
  });
});

describe('VideosService.list', () => {
  /**
   * Ten videos means ten six-hour grants on a page where at most one will be
   * clicked. The thumbnail is the only URL the library actually renders.
   */
  it('leaves playback unsigned across the library', async () => {
    const { service, db, storage } = build();
    db.select.mockReturnValueOnce(queryResult([videoRow(), videoRow({ id: 'video-2' })]));

    const page = await service.list(USER, { filter: 'all', limit: 50 } as never);

    expect(page.videos.map((v) => v.playbackUrl)).toEqual([null, null]);
    expect(storage.signGetUrl).toHaveBeenCalledTimes(2);
    expect(storage.signGetUrl).not.toHaveBeenCalledWith(
      expect.stringContaining('source.mp4'),
      expect.anything(),
    );
  });
});

describe('VideosService.createDraft', () => {
  const input = {
    title: 'A take',
    durationMs: 300_000,
    sizeBytes: 100 * 1024 * 1024,
    mimeType: 'video/mp4',
    hasAudio: true,
  };

  it('refuses the eleventh video', async () => {
    const { service, db } = build();
    db.select.mockReturnValueOnce(
      queryResult([profileRow({ videoCount: QUOTAS.maxVideosPerUser })]),
    );

    await expect(service.createDraft(USER, input as never)).rejects.toMatchObject({
      status: 403,
      response: { error: 'quota_videos_exceeded' },
    });
  });

  /**
   * The regression guard for dropping `maxTotalBytesPerUser`. This user is
   * carrying 900 MB across nine takes and is recording a tenth — which the old
   * 600 MB total would have refused, on their last remaining slot, for a reason
   * they had no way to see coming. Ten slots and 300 seconds are the allowance
   * now, and both of those are still checked.
   */
  it('lets a user fill their tenth slot however large the first nine were', async () => {
    const { service, db } = build();
    db.select.mockReturnValueOnce(
      queryResult([profileRow({ videoCount: 9, storageBytes: 900 * 1024 * 1024 })]),
    );
    db.insert.mockReturnValueOnce(queryResult([videoRow({ status: 'draft' })]));

    const video = await service.createDraft(USER, input);

    expect(video.status).toBe('draft');
    // And the slot is taken the moment the draft exists — ten drafts opened at
    // once is exactly what the counter is there to stop.
    expect(db.update).toHaveBeenCalledOnce();
  });

  it('refuses a container it cannot name an extension for', async () => {
    const { service } = build();

    await expect(
      service.createDraft(USER, { ...input, mimeType: 'video/quicktime' }),
    ).rejects.toMatchObject({ status: 415, response: { error: 'unsupported_container' } });
  });
});

beforeEach(() => {
  vi.clearAllMocks();
});

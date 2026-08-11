import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDatabase, payloadOf, queryResult } from '../../test/fake-db';
import { profileRow, TEST_USER, TEST_VIDEO_ID, videoRow } from '../../test/fixtures';
import { QUOTAS } from '../common/constants/quotas';
import {
  PLAYBACK_URL_TTL_RESTRICTED_SEC,
  PLAYBACK_URL_TTL_SEC,
} from '../storage/storage.constants';
import type { ListVideosQuery } from './dto/list-videos.dto';
import { VideosService } from './videos.service';

function build() {
  const db = fakeDatabase();

  const storage = {
    signGetUrl: vi.fn((key: string) => Promise.resolve(`https://signed/${key}`)),
    signDownloadUrl: vi.fn((key: string, filename: string) =>
      Promise.resolve(`https://signed/${key}?as=${filename}`),
    ),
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

    const video = await service.getOwned(TEST_USER, TEST_VIDEO_ID);

    expect(video.playbackUrl).toBe(`https://signed/videos/${TEST_VIDEO_ID}/source.mp4`);
    expect(storage.signGetUrl).toHaveBeenCalledWith(
      `videos/${TEST_VIDEO_ID}/source.mp4`,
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

      const video = await service.getOwned(TEST_USER, TEST_VIDEO_ID);

      expect(video.playbackUrl).toBeNull();
      expect(storage.signGetUrl).not.toHaveBeenCalled();
    },
  );

  /** The URL is a bearer token; the narrower the audience, the shorter it lives. */
  it('gives a restricted video the shorter TTL', async () => {
    const { service, db, storage } = build();
    db.select.mockReturnValueOnce(queryResult([videoRow({ visibility: 'restricted' })]));

    await service.getOwned(TEST_USER, TEST_VIDEO_ID);

    expect(storage.signGetUrl).toHaveBeenCalledWith(
      `videos/${TEST_VIDEO_ID}/source.mp4`,
      PLAYBACK_URL_TTL_RESTRICTED_SEC,
    );
  });

  /**
   * The same grant over the same bytes as playback, so it follows the same
   * rules — nothing to sign before the object exists, and a restricted video's
   * URL still expires sooner.
   */
  it('signs a download under the recording’s own name', async () => {
    const { service, storage } = build();

    const url = await service.signDownload(videoRow({ title: 'Sprint demo' }));

    expect(storage.signDownloadUrl).toHaveBeenCalledWith(
      `videos/${TEST_VIDEO_ID}/source.mp4`,
      'Sprint demo.mp4',
      PLAYBACK_URL_TTL_SEC,
    );
    expect(url).toContain('as=Sprint demo.mp4');
  });

  it('refuses to sign a download for a video that was never assembled', async () => {
    const { service, storage } = build();

    await expect(service.signDownload(videoRow({ status: 'uploading' }))).resolves.toBeNull();
    expect(storage.signDownloadUrl).not.toHaveBeenCalled();
  });

  it('404s for a video that is not this user’s', async () => {
    const { service, db } = build();
    db.select.mockReturnValueOnce(queryResult([]));

    await expect(service.getOwned(TEST_USER, TEST_VIDEO_ID)).rejects.toMatchObject({ status: 404 });
  });
});

describe('VideosService.list', () => {
  /** `list` joins `transcripts`, so its rows arrive under a `video` key. */
  const listQuery = (over: Partial<ListVideosQuery> = {}): ListVideosQuery => ({
    filter: 'all',
    limit: 50,
    sort: 'newest',
    ...over,
  });

  /**
   * Ten videos means ten six-hour grants on a page where at most one will be
   * clicked. The thumbnail is the only URL the library actually renders.
   */
  it('leaves playback unsigned across the library', async () => {
    const { service, db, storage } = build();
    db.select.mockReturnValueOnce(
      queryResult([{ video: videoRow() }, { video: videoRow({ id: 'video-2' }) }]),
    );

    const page = await service.list(TEST_USER, listQuery());

    expect(page.videos.map((v) => v.playbackUrl)).toEqual([null, null]);
    expect(storage.signGetUrl).toHaveBeenCalledTimes(2);
    expect(storage.signGetUrl).not.toHaveBeenCalledWith(
      expect.stringContaining('source.mp4'),
      expect.anything(),
    );
  });

  /**
   * The page is fetched with `limit + 1` rows: the extra one is how "is there
   * more" is answered without a second `COUNT(*)`, and it must not be rendered.
   */
  it('drops the probe row and hands back a cursor', async () => {
    const { service, db } = build();
    db.select.mockReturnValueOnce(
      queryResult([
        { video: videoRow({ id: '7a3f2c8e-0000-4000-8000-00000000000a' }) },
        { video: videoRow({ id: '7a3f2c8e-0000-4000-8000-00000000000b' }) },
      ]),
    );

    const page = await service.list(TEST_USER, listQuery({ limit: 1 }));

    expect(page.videos).toHaveLength(1);
    expect(page.nextCursor).not.toBeNull();
  });

  it('reports the last page by answering with no cursor', async () => {
    const { service, db } = build();
    db.select.mockReturnValueOnce(queryResult([{ video: videoRow() }]));

    const page = await service.list(TEST_USER, listQuery({ limit: 24 }));

    expect(page.nextCursor).toBeNull();
  });
});

describe('VideosService.createDraft', () => {
  const FOLDER_ID = '7a3f2c8e-0000-4000-8000-0000000000f1';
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

    await expect(service.createDraft(TEST_USER, input as never)).rejects.toMatchObject({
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

    const video = await service.createDraft(TEST_USER, input);

    expect(video.status).toBe('draft');
    // And the slot is taken the moment the draft exists — ten drafts opened at
    // once is exactly what the counter is there to stop.
    expect(db.update).toHaveBeenCalledOnce();
  });

  it('refuses a container it cannot name an extension for', async () => {
    const { service } = build();

    await expect(
      service.createDraft(TEST_USER, { ...input, mimeType: 'video/quicktime' }),
    ).rejects.toMatchObject({ status: 415, response: { error: 'unsupported_container' } });
  });

  /**
   * The save screen files a recording as it creates it, so a folder id arrives
   * on this route now as well as on `PATCH`. It goes onto the row.
   */
  it('files the draft into the folder the save screen chose', async () => {
    const { service, db } = build();
    // The ownership check, then the profile row the transaction locks.
    db.select
      .mockReturnValueOnce(queryResult([{ id: FOLDER_ID }]))
      .mockReturnValueOnce(queryResult([profileRow({ videoCount: 0 })]));
    const builder = queryResult([videoRow({ status: 'draft' })]);
    db.insert.mockReturnValueOnce(builder);

    await service.createDraft(TEST_USER, { ...input, folderId: FOLDER_ID });

    expect(payloadOf(builder, 'values')).toMatchObject({ folderId: FOLDER_ID });
  });

  /**
   * The IDOR §13.1 warns about, on the create route this time: without the
   * `ownerId` in the predicate this would file the caller's recording into
   * somebody else's folder and confirm the id was real by answering 201.
   */
  it('refuses a folder that is not the caller’s, before taking any lock', async () => {
    const { service, db } = build();
    db.select.mockReturnValueOnce(queryResult([]));

    await expect(
      service.createDraft(TEST_USER, { ...input, folderId: FOLDER_ID }),
    ).rejects.toMatchObject({ status: 404, response: { error: 'folder_not_found' } });

    expect(db.insert).not.toHaveBeenCalled();
    expect(db.update).not.toHaveBeenCalled();
  });
});

beforeEach(() => {
  vi.clearAllMocks();
});

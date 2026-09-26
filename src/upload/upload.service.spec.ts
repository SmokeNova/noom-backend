import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TEST_USER, videoRow } from '../../test/fixtures';
import { QUOTAS } from '../common/constants/quotas';
import { PART_SIZE, partCountFor } from '../storage/storage.constants';
import type { VideoRow } from '../videos/video.response';
import { UploadService } from './upload.service';

const MIB = 1024 * 1024;
/** Two full parts and a short one — the shape almost every real recording has. */
const SIZE = PART_SIZE * 2 + 1234;

/**
 * An upload in flight, over the shared fixture: multipart open, no poster yet,
 * and a size that is two full parts plus a short one.
 */
function uploadingRow(over: Partial<VideoRow> = {}): VideoRow {
  return videoRow({
    status: 'uploading',
    thumbnailKey: null,
    uploadId: 'upload-1',
    sizeBytes: SIZE,
    ...over,
  });
}

function build(row: VideoRow = uploadingRow()) {
  const storage = {
    createMultipart: vi.fn().mockResolvedValue({ uploadId: 'upload-1' }),
    signPartUrls: vi.fn((_k: string, _u: string, parts: { partNumber: number }[]) =>
      Promise.resolve(
        parts.map((p) => ({ partNumber: p.partNumber, url: `https://signed/${p.partNumber}` })),
      ),
    ),
    completeMultipart: vi.fn().mockResolvedValue(undefined),
    abortMultipart: vi.fn().mockResolvedValue(undefined),
    signPutUrl: vi.fn().mockResolvedValue('https://signed/put'),
    signGetUrl: vi.fn().mockResolvedValue('https://signed/get'),
    head: vi.fn().mockResolvedValue({ sizeBytes: SIZE }),
    delete: vi.fn().mockResolvedValue(undefined),
  };

  const videosService = {
    requireOwned: vi.fn().mockResolvedValue(row),
    deleteVideo: vi.fn().mockResolvedValue(true),
  };

  const governor = {
    admit: vi.fn().mockResolvedValue(undefined),
    commit: vi.fn().mockResolvedValue(true),
    release: vi.fn().mockResolvedValue(undefined),
    recordPartMints: vi.fn().mockResolvedValue(undefined),
  };

  const updatedRow = { ...row, status: 'ready' as const };
  const db = {
    update: vi.fn(() => ({
      set: () => ({ where: () => ({ returning: () => Promise.resolve([updatedRow]) }) }),
    })),
    transaction: vi.fn((fn: (tx: unknown) => unknown) => fn(db)),
  };

  const service = new UploadService(
    db as never,
    storage as never,
    videosService as never,
    governor as never,
  );

  return { service, storage, videosService, governor, db };
}

describe('UploadService.init', () => {
  it('reserves before it opens a multipart upload', async () => {
    // Order is the whole point (§2.6.4): reserving first can leave bytes held
    // for an upload that never happened, which an hour reclaims. Opening first
    // can leave billed parts in the bucket that no reservation covers.
    const { service, storage, governor } = build(uploadingRow({ uploadId: null, status: 'draft' }));
    const order: string[] = [];
    governor.admit.mockImplementation(() => {
      order.push('admit');
      return Promise.resolve();
    });
    storage.createMultipart.mockImplementation(() => {
      order.push('createMultipart');
      return Promise.resolve({ uploadId: 'upload-1' });
    });

    await service.init(TEST_USER, 'video-1');

    expect(order).toEqual(['admit', 'createMultipart']);
  });

  it('reuses the open upload when init is retried', async () => {
    const { service, storage, governor } = build(uploadingRow({ uploadId: 'upload-1' }));

    const result = await service.init(TEST_USER, 'video-1');

    expect(governor.admit).toHaveBeenCalledOnce();
    // A second CreateMultipartUpload would orphan the first, leaving its parts
    // in the bucket with nothing pointing at them.
    expect(storage.createMultipart).not.toHaveBeenCalled();
    expect(result).toEqual({
      partSize: PART_SIZE,
      partCount: 3,
      partUrlTtlSec: expect.any(Number) as number,
    });
  });

  it('refuses to re-open an upload for a video that is already ready', async () => {
    const { service, governor } = build(uploadingRow({ status: 'ready', uploadId: null }));

    await expect(service.init(TEST_USER as never, 'video-1')).rejects.toMatchObject({
      status: 409,
    });
    expect(governor.admit).not.toHaveBeenCalled();
  });
});

describe('UploadService.partUrls', () => {
  it('signs each part to its exact length, with the last part short', async () => {
    const { service } = build();

    const urls = await service.partUrls(TEST_USER, 'video-1', { partNumbers: [1, 2, 3] });

    expect(urls.map((u) => u.contentLength)).toEqual([PART_SIZE, PART_SIZE, 1234]);
  });

  /**
   * The structural byte ceiling (§2.6.3). Without this a client could ask for
   * part 4, 5, 6… of a three-part video and push 8 MiB at each one.
   */
  it("refuses a part number past the video's part count", async () => {
    const { service, governor } = build();

    await expect(
      service.partUrls(TEST_USER as never, 'video-1', { partNumbers: [3, 4] }),
    ).rejects.toMatchObject({ status: 400, response: { error: 'part_out_of_range' } });

    // And refuses before spending a mint from the per-part budget.
    expect(governor.recordPartMints).not.toHaveBeenCalled();
  });

  it('will not mint until an upload has been opened', async () => {
    const { service } = build(uploadingRow({ uploadId: null, status: 'draft' }));

    await expect(
      service.partUrls(TEST_USER as never, 'video-1', { partNumbers: [1] }),
    ).rejects.toMatchObject({ status: 409, response: { error: 'upload_not_started' } });
  });

  /**
   * The signed length and the advertised one have to be the same number or the
   * ceiling is a fiction. If the provider ever answers with a part nobody asked
   * for, the honest response is a 500 here rather than a URL carrying a length
   * the client was not told about — that surfaces as a bare 403 from the bucket,
   * mid-upload, with nothing pointing back at this method.
   */
  it('fails loudly if the provider signs a part that was never requested', async () => {
    const { service, storage } = build();
    storage.signPartUrls.mockResolvedValue([{ partNumber: 99, url: 'https://signed/99' }]);

    await expect(
      service.partUrls(TEST_USER as never, 'video-1', { partNumbers: [1] }),
    ).rejects.toMatchObject({ status: 500, response: { error: 'part_url_mismatch' } });
  });

  it('caps a 150 MB video at 19 parts, so the ceiling is 19 x 8 MiB', async () => {
    const { service } = build(uploadingRow({ sizeBytes: QUOTAS.maxVideoBytes }));
    const partCount = partCountFor(QUOTAS.maxVideoBytes);

    await expect(
      service.partUrls(TEST_USER as never, 'video-1', { partNumbers: [partCount + 1] }),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe('UploadService.complete', () => {
  const allParts = [
    { partNumber: 1, etag: '"a"' },
    { partNumber: 2, etag: '"b"' },
    { partNumber: 3, etag: '"c"' },
  ];

  it('writes the ledger from the verified size, not the declared one', async () => {
    const { service, storage, governor } = build();
    storage.head.mockResolvedValue({ sizeBytes: 5 * MIB });

    await service.complete(TEST_USER, 'video-1', { parts: allParts, hasThumbnail: false });

    // The declaration was ~16 MiB. What the bucket reports is what counts.
    expect(governor.commit).toHaveBeenCalledWith('video-1', 5 * MIB);
  });

  it('cannot restore a video whose deletion started during multipart completion', async () => {
    const { service, db, governor } = build();
    db.update.mockImplementationOnce(() => ({
      set: () => ({ where: () => ({ returning: () => Promise.resolve([]) }) }),
    }));

    await expect(
      service.complete(TEST_USER, 'video-1', {
        parts: allParts,
        hasThumbnail: false,
      }),
    ).rejects.toMatchObject({ status: 409, response: { error: 'video_deleting' } });
    expect(governor.commit).not.toHaveBeenCalled();
  });

  it('does not report success if deletion starts before the ledger commit', async () => {
    const { service, governor } = build();
    governor.commit.mockResolvedValueOnce(false);

    await expect(
      service.complete(TEST_USER, 'video-1', { parts: allParts, hasThumbnail: false }),
    ).rejects.toMatchObject({ status: 409, response: { error: 'video_deleting' } });
  });

  it('refuses a part list with a gap rather than assembling a truncated video', async () => {
    const { service, storage } = build();

    await expect(
      service.complete(TEST_USER as never, 'video-1', {
        parts: [allParts[0], allParts[2]],
        hasThumbnail: false,
      }),
    ).rejects.toMatchObject({ status: 400, response: { error: 'incomplete_parts' } });

    expect(storage.completeMultipart).not.toHaveBeenCalled();
  });

  it('refuses a duplicated part number', async () => {
    const { service } = build();

    await expect(
      service.complete(TEST_USER as never, 'video-1', {
        parts: [...allParts, allParts[0]],
        hasThumbnail: false,
      }),
    ).rejects.toMatchObject({ status: 400, response: { error: 'duplicate_parts' } });
  });

  it('fails loudly when the object is not there after a successful complete', async () => {
    const { service, storage, governor } = build();
    storage.head.mockResolvedValue(null);

    await expect(
      service.complete(TEST_USER as never, 'video-1', { parts: allParts, hasThumbnail: false }),
    ).rejects.toMatchObject({ status: 500 });

    // Nothing safe can be concluded about the bytes, so the reservation stays
    // held until it expires rather than being released against a missing object.
    expect(governor.commit).not.toHaveBeenCalled();
    expect(governor.release).not.toHaveBeenCalled();
  });

  /**
   * §14.1 enforcement point 4. Unreachable while the signed `Content-Length`
   * holds, and kept precisely so the per-video ceiling does not depend on one
   * provider's behaviour.
   */
  it('deletes an object that came back over the per-video cap', async () => {
    const { service, storage, videosService } = build();
    storage.head.mockResolvedValue({ sizeBytes: QUOTAS.maxVideoBytes + 1 });

    await expect(
      service.complete(TEST_USER as never, 'video-1', { parts: allParts, hasThumbnail: false }),
    ).rejects.toMatchObject({ status: 413, response: { error: 'video_too_large' } });

    expect(storage.delete).toHaveBeenCalledWith(uploadingRow().storageKey);
    expect(videosService.deleteVideo).toHaveBeenCalled();
  });

  it('only records a thumbnail it can see in the bucket', async () => {
    const { service, storage } = build();
    // The client says it uploaded a poster; HeadObject says otherwise.
    storage.head.mockImplementation((key: string) =>
      Promise.resolve(key.startsWith('thumbs/') ? null : { sizeBytes: SIZE }),
    );

    const result = await service.complete(TEST_USER, 'video-1', {
      parts: allParts,
      hasThumbnail: true,
    });

    expect(result.thumbnailUrl).toBeNull();
  });
});

describe('UploadService.abort', () => {
  it('routes a cancelled upload through permanent cleanup', async () => {
    const { service, videosService } = build();

    await service.abort(TEST_USER, 'video-1');

    // The video service retains the slot until the bucket confirms deletion.
    expect(videosService.deleteVideo).toHaveBeenCalledWith(TEST_USER, 'video-1');
  });

  it('refuses to abort an upload that already finished', async () => {
    const { service, videosService } = build(uploadingRow({ status: 'ready', uploadId: null }));

    await expect(service.abort(TEST_USER as never, 'video-1')).rejects.toMatchObject({
      status: 409,
    });
    expect(videosService.deleteVideo).not.toHaveBeenCalled();
  });
});

describe('UploadService.thumbnailUrl', () => {
  it('does not mint a new PUT after the video is ready', async () => {
    const { service, storage } = build(uploadingRow({ status: 'ready', uploadId: null }));

    await expect(service.thumbnailUrl(TEST_USER, 'video-1')).rejects.toMatchObject({ status: 409 });
    expect(storage.signPutUrl).not.toHaveBeenCalled();
  });
});

beforeEach(() => {
  vi.clearAllMocks();
});

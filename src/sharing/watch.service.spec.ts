import { describe, expect, it, vi } from 'vitest';
import { TEST_USER, videoRow } from '../../test/fixtures';
import { PLAYBACK_URL_TTL_SEC } from '../storage/storage.constants';
import type { VideoAccessContext } from './video-access.guard';
import { WatchService } from './watch.service';

function build() {
  const videos = {
    signDownload: vi.fn().mockResolvedValue('https://signed/download'),
    signPlayback: vi.fn().mockResolvedValue('https://signed/playback'),
  };

  const service = new WatchService({} as never, {} as never, videos as never, {} as never);

  return { service, videos };
}

function access(over: Partial<VideoAccessContext> = {}): VideoAccessContext {
  return {
    video: videoRow(),
    role: 'viewer',
    viewer: null,
    ...over,
  };
}

/**
 * `VideoAccessGuard` has already run by the time any of this is reached, so
 * these tests are about the *second* question — not "may this person see the
 * video" but "did the owner allow copies of it".
 */
describe('WatchService.download', () => {
  it('signs a download when the owner allowed it', async () => {
    const { service, videos } = build();

    const result = await service.download(access({ video: videoRow({ allowDownload: true }) }));

    expect(result).toEqual({ url: 'https://signed/download', expiresInSec: PLAYBACK_URL_TTL_SEC });
    expect(videos.signDownload).toHaveBeenCalled();
  });

  it('refuses when the owner did not, even for someone the guard let watch', async () => {
    const { service, videos } = build();

    await expect(service.download(access())).rejects.toMatchObject({ status: 403 });
    expect(videos.signDownload).not.toHaveBeenCalled();
  });

  /**
   * A switch that locks its own author out of their recording would be a bug,
   * not a policy — `allowDownload` is about who *else* may keep a copy.
   */
  it('lets the owner download their own recording regardless of the switch', async () => {
    const { service } = build();

    await expect(
      service.download(access({ role: 'owner', viewer: TEST_USER })),
    ).resolves.toMatchObject({ url: 'https://signed/download' });
  });

  /** Nothing was ever assembled, so there is no object to hand out. */
  it('404s when there is no file behind the row', async () => {
    const { service, videos } = build();
    videos.signDownload.mockResolvedValue(null);

    await expect(
      service.download(access({ video: videoRow({ allowDownload: true, status: 'uploading' }) })),
    ).rejects.toMatchObject({ status: 404 });
  });
});

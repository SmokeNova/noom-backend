import type { ExecutionContext } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { videoRow } from '../../test/fixtures';
import { REQUEST_USER_KEY } from '../auth/auth.constants';
import type { VideosService } from '../videos/videos.service';
import { VIDEO_ACCESS_KEY, VideoAccessGuard } from './video-access.guard';

function build(video: ReturnType<typeof videoRow> | null = videoRow()) {
  const videos = { findBySlug: vi.fn().mockResolvedValue(video) } as unknown as VideosService;
  return { videos, guard: new VideoAccessGuard(videos) };
}

function contextFor(req: Record<string, unknown>): ExecutionContext {
  return { switchToHttp: () => ({ getRequest: () => req }) } as unknown as ExecutionContext;
}

describe('VideoAccessGuard', () => {
  it('attaches the allowed row and viewer role', async () => {
    const { guard, videos } = build();
    const req: Record<string, unknown> = { params: { slug: videoRow().slug }, headers: {} };

    await expect(guard.canActivate(contextFor(req))).resolves.toBe(true);
    expect(req[VIDEO_ACCESS_KEY]).toMatchObject({ role: 'viewer' });
    expect(videos.findBySlug).toHaveBeenCalledOnce();
  });

  it('recognises the owner session left by OptionalAuthGuard', async () => {
    const row = videoRow({ visibility: 'private' });
    const { guard } = build(row);
    const req: Record<string, unknown> = {
      params: { slug: row.slug },
      headers: {},
      [REQUEST_USER_KEY]: { id: row.ownerId },
    };

    await guard.canActivate(contextFor(req));
    expect(req[VIDEO_ACCESS_KEY]).toMatchObject({ role: 'owner' });
  });

  it('returns the same 404 for a private video and an unknown slug', async () => {
    const request = () => ({ params: { slug: videoRow().slug }, headers: {} });
    const privateGuard = build(videoRow({ visibility: 'private' })).guard;
    const missingGuard = build(null).guard;

    const [privateError, missingError] = await Promise.all([
      privateGuard
        .canActivate(contextFor(request()))
        .catch((error: { response: unknown }) => error.response),
      missingGuard
        .canActivate(contextFor(request()))
        .catch((error: { response: unknown }) => error.response),
    ]);
    expect(privateError).toEqual(missingError);
  });

  it('404s a route with no slug rather than failing open', async () => {
    await expect(
      build().guard.canActivate(contextFor({ params: {}, headers: {} })),
    ).rejects.toMatchObject({
      status: 404,
    });
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExecutionContext } from '@nestjs/common';
import { videoRow } from '../../test/fixtures';
import { REQUEST_USER_KEY } from '../auth/auth.constants';
import type { VideosService } from '../videos/videos.service';
import { VIDEO_ACCESS_KEY, VideoAccessGuard } from './video-access.guard';
import type { VideoAccessService } from './video-access.service';
import type { VideoPasswordService } from './video-password.service';

/**
 * The guard itself is thin — `access-result.spec.ts` owns the decisions. What is
 * tested here is the wiring around them: that a denial becomes the right status
 * code, and that what the handler receives is the row access was granted
 * against rather than one it looked up again.
 */
function build(over: { video?: ReturnType<typeof videoRow> | null } = {}) {
  const videos = {
    findBySlug: vi.fn().mockResolvedValue(over.video === undefined ? videoRow() : over.video),
  } as unknown as VideosService;
  const access = {
    findGrant: vi.fn().mockResolvedValue(null),
  } as unknown as VideoAccessService;
  const passwords = {
    hasValidToken: vi.fn().mockReturnValue(false),
  } as unknown as VideoPasswordService;

  return { videos, access, passwords, guard: new VideoAccessGuard(videos, access, passwords) };
}

function contextFor(req: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('VideoAccessGuard', () => {
  let ctx: ReturnType<typeof build>;

  beforeEach(() => {
    ctx = build();
  });

  it('attaches the row and role it resolved, for the handler to use', async () => {
    const req: Record<string, unknown> = {
      params: { slug: 'slug0000000000000000aa' },
      headers: {},
    };

    await expect(ctx.guard.canActivate(contextFor(req))).resolves.toBe(true);

    expect(req[VIDEO_ACCESS_KEY]).toMatchObject({ role: 'viewer' });
    // The handler acts on this row rather than fetching its own — a second
    // lookup is a second chance for the two to disagree.
    expect(ctx.videos.findBySlug).toHaveBeenCalledTimes(1);
  });

  it('reads the session the optional-auth guard left behind', async () => {
    const owner = { id: videoRow().ownerId };
    const req: Record<string, unknown> = {
      params: { slug: 'slug0000000000000000aa' },
      headers: {},
      [REQUEST_USER_KEY]: owner,
    };

    await ctx.guard.canActivate(contextFor(req));

    expect(req[VIDEO_ACCESS_KEY]).toMatchObject({ role: 'owner' });
  });

  it('404s an unknown slug', async () => {
    const missing = build({ video: null });
    const req = { params: { slug: 'nosuchslug0000000000aa' }, headers: {} };

    await expect(missing.guard.canActivate(contextFor(req))).rejects.toMatchObject({ status: 404 });
  });

  it('404s a route wearing the guard with no :slug to resolve', async () => {
    // A wiring mistake that would otherwise fail open on the next line.
    await expect(
      ctx.guard.canActivate(contextFor({ params: {}, headers: {} })),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('turns auth_required into a 401 the sign-in page can act on', async () => {
    const restricted = build({ video: videoRow({ visibility: 'restricted' }) });
    const req = { params: { slug: 'slug0000000000000000aa' }, headers: {} };

    await expect(restricted.guard.canActivate(contextFor(req))).rejects.toMatchObject({
      status: 401,
      response: { error: 'auth_required' },
    });
  });

  it('turns password_required into a 403 with a code the page branches on', async () => {
    const locked = build({ video: videoRow({ passwordHash: '$argon2id$…' }) });
    const req = { params: { slug: 'slug0000000000000000aa' }, headers: {} };

    await expect(locked.guard.canActivate(contextFor(req))).rejects.toMatchObject({
      status: 403,
      response: { error: 'password_required' },
    });
  });

  it('turns expired into a 410', async () => {
    const gone = build({ video: videoRow({ expiresAt: new Date('2020-01-01T00:00:00Z') }) });
    const req = { params: { slug: 'slug0000000000000000aa' }, headers: {} };

    await expect(gone.guard.canActivate(contextFor(req))).rejects.toMatchObject({ status: 410 });
  });

  it('answers a private video with the same 404 an unknown slug gets', async () => {
    const priv = build({ video: videoRow({ visibility: 'private' }) });
    const missing = build({ video: null });
    const req = { params: { slug: 'slug0000000000000000aa' }, headers: {} };

    const [a, b] = await Promise.all([
      priv.guard.canActivate(contextFor(req)).catch((e: { response: unknown }) => e.response),
      missing.guard.canActivate(contextFor(req)).catch((e: { response: unknown }) => e.response),
    ]);

    // Byte-identical, so a prober cannot tell a real slug from a guess.
    expect(a).toEqual(b);
  });
});

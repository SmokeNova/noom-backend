import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { fakeDatabase, payloadOf, queryResult } from '../../test/fake-db';
import { TEST_USER, videoRow } from '../../test/fixtures';
import { ANON_ID_COOKIE } from '../common/cookies';
import type { Env } from '../config/env.schema';
import type { AccessRole } from '../sharing/access-result';
import type { VideoAccessContext } from '../sharing/video-access.guard';
import type { VideosService } from '../videos/videos.service';
import { RETENTION_BUCKETS, ViewsService } from './views.service';

const ANON = '11111111-2222-4333-8444-555555555555';
const SESSION_ID = 'a1111111-2222-4333-8444-555555555555';
const VIEWER = { ...TEST_USER, id: 'user_2', name: 'Dev Rao' };

function access(role: AccessRole = 'viewer', over = {}): VideoAccessContext {
  return { video: videoRow(over), role, viewer: null };
}

const req = (cookie = `${ANON_ID_COOKIE}=${ANON}`) =>
  ({ headers: { cookie }, ip: '203.0.113.9' }) as unknown as Request;
const res = () => ({ cookie: vi.fn() }) as unknown as Response;

function build() {
  const db = fakeDatabase();
  db.update.mockReturnValue(queryResult([{ id: videoRow().id }]));
  const videos = {
    requireOwned: vi.fn().mockResolvedValue(videoRow()),
  } as unknown as VideosService;
  const config = {
    get: vi.fn((key: string) => (key === 'IP_HASH_SALT' ? 'a-salt-of-16-chars-min' : 'test')),
  } as unknown as ConfigService<Env, true>;

  return { db, videos, service: new ViewsService(db.db, videos, config) };
}

describe('ViewsService', () => {
  let ctx: ReturnType<typeof build>;

  beforeEach(() => {
    ctx = build();
  });

  describe('start', () => {
    it('does not count the owner watching their own video', async () => {
      // Loom does not either, and the reason is that an owner opens their own
      // video far more often than the audience does.
      await expect(ctx.service.start(access('owner'), TEST_USER, req(), res())).resolves.toEqual({
        viewSessionId: null,
      });
      expect(ctx.db.select).not.toHaveBeenCalled();
    });

    it('opens a session for an anonymous viewer and counts the play', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([])); // nothing in 24 h
      ctx.db.select.mockReturnValueOnce(queryResult([])); // never watched
      ctx.db.insert.mockReturnValueOnce(queryResult([{ id: SESSION_ID }]));

      const result = await ctx.service.start(access(), null, req(), res());

      expect(result.viewSessionId).toBe(SESSION_ID);
      expect(payloadOf(ctx.db.insert.mock.results[0]?.value, 'values')).toMatchObject({
        anonId: ANON,
        viewerId: null,
      });
    });

    it('does not recreate analytics after deletion begins', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([]));
      ctx.db.select.mockReturnValueOnce(queryResult([]));
      ctx.db.update.mockReturnValueOnce(queryResult([]));

      await expect(ctx.service.start(access(), null, req(), res())).rejects.toMatchObject({
        status: 404,
      });
      expect(ctx.db.insert).not.toHaveBeenCalled();
    });

    it('stores a hashed ip and never the address', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([]));
      ctx.db.select.mockReturnValueOnce(queryResult([]));
      ctx.db.insert.mockReturnValueOnce(queryResult([{ id: SESSION_ID }]));

      await ctx.service.start(access(), null, req(), res());

      const written = payloadOf<{ ipHash: string }>(ctx.db.insert.mock.results[0]?.value, 'values');
      expect(written?.ipHash).toMatch(/^[0-9a-f]{64}$/);
      expect(JSON.stringify(written)).not.toContain('203.0.113.9');
    });

    it('reuses the row from a visit inside the 24-hour window', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([{ id: SESSION_ID }]));

      const result = await ctx.service.start(access(), null, req(), res());

      expect(result.viewSessionId).toBe(SESSION_ID);
      // A refreshed page is one person who watched, not two.
      expect(ctx.db.insert).not.toHaveBeenCalled();
    });

    it('counts a new play but not a new person for someone returning next week', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([])); // outside the window
      ctx.db.select.mockReturnValueOnce(queryResult([{ id: 'older-row' }])); // but not new
      ctx.db.insert.mockReturnValueOnce(queryResult([{ id: SESSION_ID }]));

      await ctx.service.start(access(), null, req(), res());

      const counters = payloadOf<Record<string, unknown>>(
        ctx.db.update.mock.results[0]?.value,
        'set',
      );
      expect(counters).toHaveProperty('viewCount');
      expect(counters).toHaveProperty('uniqueViewCount');
    });

    it('attributes a signed-in viewer to their account', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([]));
      ctx.db.select.mockReturnValueOnce(queryResult([]));
      ctx.db.insert.mockReturnValueOnce(queryResult([{ id: SESSION_ID }]));

      await ctx.service.start(access('viewer'), VIEWER, req(), res());

      expect(payloadOf(ctx.db.insert.mock.results[0]?.value, 'values')).toMatchObject({
        viewerId: VIEWER.id,
      });
    });
  });

  describe('heartbeat', () => {
    it('records progress for the anonymous viewer who owns the session', async () => {
      ctx.db.select.mockReturnValueOnce(
        queryResult([{ id: SESSION_ID, viewerId: null, anonId: ANON }]),
      );

      await ctx.service.heartbeat(
        SESSION_ID,
        { positionMs: 30_000, watchedMs: 28_000, completed: false },
        null,
        req(),
        res(),
      );

      expect(ctx.db.update).toHaveBeenCalled();
    });

    it('refuses a session belonging to a different anonymous viewer', async () => {
      // The id is a uuid the browser holds; without this check anyone holding
      // one could inflate someone else's watch time.
      ctx.db.select.mockReturnValueOnce(
        queryResult([{ id: SESSION_ID, viewerId: null, anonId: 'someone-else' }]),
      );

      await expect(
        ctx.service.heartbeat(
          SESSION_ID,
          { positionMs: 1, watchedMs: 1, completed: false },
          null,
          req(),
          res(),
        ),
      ).rejects.toMatchObject({ status: 404 });
    });

    it("refuses a signed-in viewer's session presented by an anonymous caller", async () => {
      ctx.db.select.mockReturnValueOnce(
        queryResult([{ id: SESSION_ID, viewerId: VIEWER.id, anonId: ANON }]),
      );

      await expect(
        ctx.service.heartbeat(
          SESSION_ID,
          { positionMs: 1, watchedMs: 1, completed: false },
          null,
          req(),
          res(),
        ),
      ).rejects.toMatchObject({ status: 404 });
    });

    it('404s an unknown session id', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([]));

      await expect(
        ctx.service.heartbeat(
          SESSION_ID,
          { positionMs: 1, watchedMs: 1, completed: false },
          null,
          req(),
          res(),
        ),
      ).rejects.toMatchObject({ status: 404 });
    });
  });

  describe('analytics', () => {
    const viewRow = (over: Record<string, unknown> = {}) => ({
      viewerId: null,
      watchedMs: 0,
      maxPositionMs: 0,
      completed: false,
      lastSeenAt: new Date('2026-08-04T00:00:00Z'),
      name: null,
      displayName: null,
      ...over,
    });

    it('rolls anonymous viewers into a count and names the signed-in ones', async () => {
      vi.mocked(ctx.videos.requireOwned).mockResolvedValueOnce(videoRow({ durationMs: 100_000 }));
      ctx.db.select.mockReturnValueOnce(
        queryResult([
          viewRow({ maxPositionMs: 50_000 }),
          viewRow({
            viewerId: 'user_5',
            name: 'Ana Silva',
            maxPositionMs: 100_000,
            completed: true,
          }),
        ]),
      );

      const analytics = await ctx.service.analytics(TEST_USER, videoRow().id);

      expect(analytics.anonymousViewers).toBe(1);
      expect(analytics.namedViewers).toEqual([
        expect.objectContaining({ name: 'Ana Silva', initials: 'AS', completed: true }),
      ]);
    });

    it('lists a returning viewer once, keeping their furthest position', async () => {
      vi.mocked(ctx.videos.requireOwned).mockResolvedValueOnce(videoRow({ durationMs: 100_000 }));
      ctx.db.select.mockReturnValueOnce(
        queryResult([
          viewRow({ viewerId: 'user_5', name: 'Ana Silva', maxPositionMs: 20_000 }),
          viewRow({ viewerId: 'user_5', name: 'Ana Silva', maxPositionMs: 90_000 }),
        ]),
      );

      const analytics = await ctx.service.analytics(TEST_USER, videoRow().id);

      expect(analytics.namedViewers).toHaveLength(1);
      expect(analytics.namedViewers[0].maxPositionMs).toBe(90_000);
    });

    it('averages watch-through across every session', async () => {
      vi.mocked(ctx.videos.requireOwned).mockResolvedValueOnce(videoRow({ durationMs: 100_000 }));
      ctx.db.select.mockReturnValueOnce(
        queryResult([viewRow({ maxPositionMs: 100_000 }), viewRow({ maxPositionMs: 50_000 })]),
      );

      const analytics = await ctx.service.analytics(TEST_USER, videoRow().id);
      expect(analytics.averageWatchThrough).toBeCloseTo(0.75);
    });

    it('builds a retention curve, not a histogram of stopping points', async () => {
      vi.mocked(ctx.videos.requireOwned).mockResolvedValueOnce(videoRow({ durationMs: 100_000 }));
      ctx.db.select.mockReturnValueOnce(queryResult([viewRow({ maxPositionMs: 50_000 })]));

      const { retention } = await ctx.service.analytics(TEST_USER, videoRow().id);

      expect(retention).toHaveLength(RETENTION_BUCKETS);
      // Someone who reached halfway is still watching at every bucket up to it.
      expect(retention.slice(0, RETENTION_BUCKETS / 2).every((n) => n === 1)).toBe(true);
      expect(retention.slice(RETENTION_BUCKETS / 2).every((n) => n === 0)).toBe(true);
    });

    it('reports nulls rather than NaN for a video nobody has watched', async () => {
      vi.mocked(ctx.videos.requireOwned).mockResolvedValueOnce(videoRow({ durationMs: 100_000 }));
      ctx.db.select.mockReturnValueOnce(queryResult([]));

      const analytics = await ctx.service.analytics(TEST_USER, videoRow().id);

      expect(analytics.averageWatchThrough).toBeNull();
      expect(analytics.completionRate).toBeNull();
    });

    it('is owner-only — requireOwned decides, and it 404s for anyone else', async () => {
      vi.mocked(ctx.videos.requireOwned).mockRejectedValueOnce(
        Object.assign(new Error('nope'), { status: 404 }),
      );

      await expect(ctx.service.analytics(VIEWER, videoRow().id)).rejects.toMatchObject({
        status: 404,
      });
    });
  });
});

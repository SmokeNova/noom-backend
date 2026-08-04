import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDatabase, payloadOf, queryResult } from '../../test/fake-db';
import { TEST_USER, TEST_VIDEO_ID, videoRow } from '../../test/fixtures';
import { QUOTAS } from '../common/constants/quotas';
import { SLUG_LENGTH } from '../common/ids';
import type { VideosService } from '../videos/videos.service';
import { VideoAccessService } from './video-access.service';

const GRANT_ID = 'b1c2d3e4-0000-4000-8000-000000000001';
const OTHER_USER = { ...TEST_USER, id: 'user_2', email: 'dev@example.com', name: 'Dev Rao' };

function build() {
  const db = fakeDatabase();
  const videos = {
    requireOwned: vi.fn().mockResolvedValue(videoRow()),
  } as unknown as VideosService;

  return { db, videos, service: new VideoAccessService(db.db, videos) };
}

function grantRow(over: Record<string, unknown> = {}) {
  return {
    id: GRANT_ID,
    videoId: TEST_VIDEO_ID,
    email: 'ana@acme.co',
    token: 'invite0000000000000abc',
    userId: null,
    claimedAt: null,
    role: 'commenter' as const,
    invitedBy: TEST_USER.id,
    createdAt: new Date('2026-08-04T00:00:00Z'),
    ...over,
  };
}

describe('VideoAccessService', () => {
  let ctx: ReturnType<typeof build>;

  beforeEach(() => {
    ctx = build();
  });

  describe("findGrant — the guard's lookup", () => {
    it('returns the role of a claimed grant', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([{ role: 'viewer' }]));
      await expect(ctx.service.findGrant(TEST_VIDEO_ID, 'user_3')).resolves.toEqual({
        role: 'viewer',
      });
    });

    it('is null when nobody has claimed one', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([]));
      await expect(ctx.service.findGrant(TEST_VIDEO_ID, 'user_3')).resolves.toBeNull();
    });
  });

  describe('create', () => {
    it('mints a token of slug length — the credential, not the address', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([])); // no existing grant
      ctx.db.select.mockReturnValueOnce(queryResult([{ count: 0 }]));
      ctx.db.insert.mockReturnValueOnce(queryResult([grantRow()]));

      await ctx.service.create(TEST_USER, TEST_VIDEO_ID, {
        email: 'ana@acme.co',
        role: 'commenter',
      });

      const written = payloadOf<{ token: string; userId?: string }>(
        ctx.db.insert.mock.results[0]?.value,
        'values',
      );
      expect(written?.token).toHaveLength(SLUG_LENGTH);
      // Never pre-bound to a user: an unverified address cannot identify anyone.
      expect(written?.userId).toBeUndefined();
    });

    it('answers with a relative invite path the web app makes absolute', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([]));
      ctx.db.select.mockReturnValueOnce(queryResult([{ count: 0 }]));
      ctx.db.insert.mockReturnValueOnce(queryResult([grantRow()]));

      const grant = await ctx.service.create(TEST_USER, TEST_VIDEO_ID, {
        email: 'ana@acme.co',
        role: 'commenter',
      });

      expect(grant.invitePath).toBe('/v/slug0000000000000000aa?invite=invite0000000000000abc');
      expect(grant.state).toBe('invited');
    });

    it('hands back the same link for an address already invited', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([grantRow()]));

      const grant = await ctx.service.create(TEST_USER, TEST_VIDEO_ID, {
        email: 'ana@acme.co',
        role: 'commenter',
      });

      // Two live tokens for one recipient is two things to revoke, and one of
      // them gets forgotten.
      expect(ctx.db.insert).not.toHaveBeenCalled();
      expect(grant.invitePath).toContain('invite0000000000000abc');
    });

    it('refuses past the per-video grant quota', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([]));
      ctx.db.select.mockReturnValueOnce(queryResult([{ count: QUOTAS.maxAccessGrantsPerVideo }]));

      await expect(
        ctx.service.create(TEST_USER, TEST_VIDEO_ID, { email: 'new@acme.co', role: 'viewer' }),
      ).rejects.toMatchObject({ status: 403 });
    });

    it("goes through requireOwned, so someone else's video is a 404", async () => {
      vi.mocked(ctx.videos.requireOwned).mockRejectedValueOnce(
        Object.assign(new Error('nope'), { status: 404 }),
      );

      await expect(
        ctx.service.create(OTHER_USER, TEST_VIDEO_ID, { email: 'a@b.co', role: 'viewer' }),
      ).rejects.toMatchObject({ status: 404 });
    });
  });

  describe('claim', () => {
    it('binds an unclaimed invite to the signed-in account', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([grantRow()]));
      ctx.db.update.mockReturnValueOnce(queryResult([{ id: GRANT_ID }]));

      await expect(
        ctx.service.claim(OTHER_USER, TEST_VIDEO_ID, 'invite0000000000000abc'),
      ).resolves.toEqual({ claimed: true });

      const written = payloadOf<{ userId: string }>(ctx.db.update.mock.results[0]?.value, 'set');
      expect(written?.userId).toBe(OTHER_USER.id);
    });

    it('is idempotent for the account that already holds it', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([grantRow({ userId: OTHER_USER.id })]));

      await expect(
        ctx.service.claim(OTHER_USER, TEST_VIDEO_ID, 'invite0000000000000abc'),
      ).resolves.toEqual({ claimed: true });
      expect(ctx.db.update).not.toHaveBeenCalled();
    });

    it('refuses an invite already claimed by somebody else', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([grantRow({ userId: 'user_9' })]));
      // The conditional update matches no row, which is also what the loser of a
      // genuine race sees.
      ctx.db.update.mockReturnValueOnce(queryResult([]));

      await expect(
        ctx.service.claim(OTHER_USER, TEST_VIDEO_ID, 'invite0000000000000abc'),
      ).rejects.toMatchObject({ status: 409 });
    });

    it('404s an unknown token', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([]));

      await expect(
        ctx.service.claim(OTHER_USER, TEST_VIDEO_ID, 'nosuchtoken0000000abc'),
      ).rejects.toMatchObject({ status: 404 });
    });
  });

  describe('revoke', () => {
    it('deletes the grant', async () => {
      ctx.db.delete.mockReturnValueOnce(queryResult([{ id: GRANT_ID }]));
      await expect(ctx.service.revoke(TEST_USER, TEST_VIDEO_ID, GRANT_ID)).resolves.toBeUndefined();
    });

    it('404s a grant id that belongs to another video', async () => {
      ctx.db.delete.mockReturnValueOnce(queryResult([]));
      await expect(ctx.service.revoke(TEST_USER, TEST_VIDEO_ID, GRANT_ID)).rejects.toMatchObject({
        status: 404,
      });
    });
  });

  describe('list', () => {
    it("reports each grant's state so the owner can see who actually arrived", async () => {
      ctx.db.select.mockReturnValueOnce(
        queryResult([
          { ...grantRow(), hasViewed: false },
          {
            ...grantRow({ id: 'g2', email: 'dev@acme.co', userId: 'user_5' }),
            hasViewed: false,
          },
          {
            ...grantRow({ id: 'g3', email: 'sam@acme.co', userId: 'user_6' }),
            hasViewed: true,
          },
        ]),
      );

      const grants = await ctx.service.list(TEST_USER, TEST_VIDEO_ID);

      expect(grants.map((g) => g.state)).toEqual(['invited', 'has_access', 'viewed']);
    });
  });
});

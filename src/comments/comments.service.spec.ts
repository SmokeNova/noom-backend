import { beforeEach, describe, expect, it } from 'vitest';
import { calledBuilderMethod, fakeDatabase, payloadOf, queryResult } from '../../test/fake-db';
import { TEST_USER, TEST_VIDEO_ID, videoRow } from '../../test/fixtures';
import { COMMENT_REACTIONS } from '../common/constants/quotas';
import type { VideoAccessContext } from '../sharing/video-access.guard';
import type { AccessRole } from '../sharing/access-result';
import { COMMENT_EDIT_WINDOW_MS } from './comment.response';
import { CommentsService } from './comments.service';

const COMMENT_ID = 'c0000000-0000-4000-8000-000000000001';
const REPLY_ID = 'c0000000-0000-4000-8000-000000000002';
const VIEWER = { ...TEST_USER, id: 'user_2', name: 'Dev Rao' };

function access(role: AccessRole = 'commenter', over = {}): VideoAccessContext {
  return { video: videoRow(over), role, viewer: null };
}

function commentRow(over: Record<string, unknown> = {}) {
  return {
    id: COMMENT_ID,
    videoId: TEST_VIDEO_ID,
    authorId: VIEWER.id,
    parentId: null,
    body: 'Dropping the plan picker is the right call.',
    timestampMs: 72_000,
    editedAt: null,
    createdAt: new Date(),
    deletedAt: null,
    ...over,
  };
}

function listRow(over: Record<string, unknown> = {}) {
  return {
    id: COMMENT_ID,
    parentId: null,
    body: 'Nice one',
    timestampMs: 12_000,
    createdAt: new Date(),
    editedAt: null,
    authorId: VIEWER.id,
    authorName: 'Dev Rao',
    authorDisplayName: null,
    ...over,
  };
}

function build() {
  const db = fakeDatabase();
  return { db, service: new CommentsService(db.db) };
}

describe('CommentsService', () => {
  let ctx: ReturnType<typeof build>;

  beforeEach(() => {
    ctx = build();
  });

  describe('create', () => {
    it("posts a timestamped comment and moves the video's counter with it", async () => {
      ctx.db.insert.mockReturnValueOnce(queryResult([commentRow()]));

      const comment = await ctx.service.create(access(), VIEWER, {
        body: 'Dropping the plan picker is the right call.',
        timestampMs: 72_000,
      });

      expect(comment.timestampMs).toBe(72_000);
      // Same transaction as the row — a counter maintained afterwards drifts the
      // first time a request fails between the two writes.
      expect(ctx.db.update).toHaveBeenCalled();
    });

    it('refuses when the owner has turned comments off', async () => {
      await expect(
        ctx.service.create(access('commenter', { allowComments: false }), VIEWER, { body: 'hi' }),
      ).rejects.toMatchObject({ status: 403 });
    });

    it('refuses a view-only grant, which may watch but not post', async () => {
      await expect(
        ctx.service.create(access('viewer'), VIEWER, { body: 'hi' }),
      ).rejects.toMatchObject({ status: 403 });
    });

    it('lets the owner comment on their own video', async () => {
      ctx.db.insert.mockReturnValueOnce(queryResult([commentRow({ authorId: TEST_USER.id })]));
      await expect(
        ctx.service.create(access('owner'), TEST_USER, { body: 'note to self' }),
      ).resolves.toMatchObject({ body: expect.any(String) });
    });

    it('refuses a reply to a reply — threading is one level (§10.1)', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([commentRow({ parentId: COMMENT_ID })]));

      await expect(
        ctx.service.create(access(), VIEWER, { body: 'nested', parentId: REPLY_ID }),
      ).rejects.toMatchObject({ status: 400 });
    });

    it('refuses a parent belonging to a different video', async () => {
      // The lookup is scoped by the video the guard let the caller into, so a
      // comment id from elsewhere simply is not found.
      ctx.db.select.mockReturnValueOnce(queryResult([]));

      await expect(
        ctx.service.create(access(), VIEWER, { body: 'reply', parentId: COMMENT_ID }),
      ).rejects.toMatchObject({ status: 404 });
    });
  });

  describe('list', () => {
    it('nests replies under their parent', async () => {
      ctx.db.select.mockReturnValueOnce(
        queryResult([listRow(), listRow({ id: REPLY_ID, parentId: COMMENT_ID })]),
      );
      ctx.db.select.mockReturnValueOnce(queryResult([]));

      const comments = await ctx.service.list(access(), VIEWER);

      expect(comments).toHaveLength(1);
      expect(comments[0].replies.map((r) => r.id)).toEqual([REPLY_ID]);
    });

    it('promotes an orphaned reply rather than losing it with its parent', async () => {
      // The parent was soft-deleted, so it is not in the result set. Dropping
      // the reply here would delete somebody else's comment as a side effect.
      ctx.db.select.mockReturnValueOnce(queryResult([listRow({ id: REPLY_ID, parentId: 'gone' })]));
      ctx.db.select.mockReturnValueOnce(queryResult([]));

      const comments = await ctx.service.list(access(), VIEWER);
      expect(comments.map((c) => c.id)).toEqual([REPLY_ID]);
    });

    it("marks the video owner as able to delete anyone's comment", async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([listRow()]));
      ctx.db.select.mockReturnValueOnce(queryResult([]));

      const [comment] = await ctx.service.list(access('owner'), TEST_USER);

      expect(comment.canDelete).toBe(true);
      // …but not to edit it. Rewriting words under someone else's name is not
      // moderation.
      expect(comment.canEdit).toBe(false);
    });

    it('closes the edit window fifteen minutes after posting', async () => {
      const old = new Date(Date.now() - COMMENT_EDIT_WINDOW_MS - 1000);
      ctx.db.select.mockReturnValueOnce(queryResult([listRow({ createdAt: old })]));
      ctx.db.select.mockReturnValueOnce(queryResult([]));

      const [comment] = await ctx.service.list(access(), VIEWER);
      expect(comment.canEdit).toBe(false);
    });

    it("counts reactions and says which are the caller's own", async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([listRow()]));
      ctx.db.select.mockReturnValueOnce(
        queryResult([
          { commentId: COMMENT_ID, emoji: '👍', userId: 'user_9' },
          { commentId: COMMENT_ID, emoji: '👍', userId: VIEWER.id },
          { commentId: COMMENT_ID, emoji: '🎉', userId: 'user_9' },
        ]),
      );

      const [comment] = await ctx.service.list(access(), VIEWER);

      expect(comment.reactions).toEqual([
        { emoji: '👍', count: 2, mine: true },
        { emoji: '🎉', count: 1, mine: false },
      ]);
    });

    it('is empty rather than querying reactions when there are no comments', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([]));
      await expect(ctx.service.list(access(), VIEWER)).resolves.toEqual([]);
      expect(ctx.db.select).toHaveBeenCalledTimes(1);
    });
  });

  describe('update', () => {
    it('lets the author edit inside the window and stamps editedAt', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([commentRow()]));
      ctx.db.update.mockReturnValueOnce(
        queryResult([commentRow({ body: 'edited', editedAt: new Date() })]),
      );
      ctx.db.select.mockReturnValueOnce(queryResult([]));

      const comment = await ctx.service.update(access(), VIEWER, COMMENT_ID, { body: 'edited' });

      expect(comment.editedAt).not.toBeNull();
      expect(payloadOf(ctx.db.update.mock.results[0]?.value, 'set')).toMatchObject({
        body: 'edited',
      });
    });

    it("refuses somebody else's comment", async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([commentRow({ authorId: 'user_9' })]));

      await expect(
        ctx.service.update(access(), VIEWER, COMMENT_ID, { body: 'not mine' }),
      ).rejects.toMatchObject({ status: 403 });
    });

    it('refuses the video owner too — deletion is moderation, editing is not', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([commentRow({ authorId: VIEWER.id })]));

      await expect(
        ctx.service.update(access('owner'), TEST_USER, COMMENT_ID, { body: 'rewritten' }),
      ).rejects.toMatchObject({ status: 403 });
    });

    it('refuses after the fifteen-minute window', async () => {
      const old = new Date(Date.now() - COMMENT_EDIT_WINDOW_MS - 1000);
      ctx.db.select.mockReturnValueOnce(queryResult([commentRow({ createdAt: old })]));

      await expect(
        ctx.service.update(access(), VIEWER, COMMENT_ID, { body: 'late' }),
      ).rejects.toMatchObject({ status: 403 });
    });
  });

  describe('remove', () => {
    it('lets the author delete their own', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([commentRow()]));
      await expect(ctx.service.remove(access(), VIEWER, COMMENT_ID)).resolves.toBeUndefined();
    });

    it("lets the video owner delete anyone's", async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([commentRow({ authorId: 'user_9' })]));
      await expect(
        ctx.service.remove(access('owner'), TEST_USER, COMMENT_ID),
      ).resolves.toBeUndefined();
    });

    it('refuses a third party', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([commentRow({ authorId: 'user_9' })]));
      await expect(ctx.service.remove(access(), VIEWER, COMMENT_ID)).rejects.toMatchObject({
        status: 403,
      });
    });

    it('soft-deletes so replies survive their parent', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([commentRow()]));
      await ctx.service.remove(access(), VIEWER, COMMENT_ID);

      expect(payloadOf(ctx.db.update.mock.results[0]?.value, 'set')).toMatchObject({
        deletedAt: expect.any(Date),
      });
      expect(ctx.db.delete).not.toHaveBeenCalled();
    });
  });

  describe('reactions', () => {
    it.each(COMMENT_REACTIONS)('accepts %s from the whitelist', async (emoji) => {
      ctx.db.select.mockReturnValueOnce(queryResult([commentRow()]));
      ctx.db.select.mockReturnValueOnce(queryResult([]));

      await expect(ctx.service.react(access(), VIEWER, COMMENT_ID, emoji)).resolves.toBeInstanceOf(
        Array,
      );
    });

    it('refuses anything not on the list', async () => {
      // Free-form emoji is a Unicode-normalization problem, and the composite
      // primary key would treat two spellings of one picture as two reactions.
      await expect(ctx.service.react(access(), VIEWER, COMMENT_ID, '🦆')).rejects.toMatchObject({
        status: 400,
      });
    });

    it('refuses a variation-selector spelling of an allowed emoji', async () => {
      await expect(ctx.service.react(access(), VIEWER, COMMENT_ID, '👍️')).rejects.toMatchObject({
        status: 400,
      });
    });

    it('leans on the composite key so a second click is a no-op, not a duplicate', async () => {
      ctx.db.select.mockReturnValueOnce(queryResult([commentRow()]));
      ctx.db.select.mockReturnValueOnce(queryResult([]));

      await ctx.service.react(access(), VIEWER, COMMENT_ID, '👍');

      expect(calledBuilderMethod(ctx.db.insert.mock.results[0]?.value, 'onConflictDoNothing')).toBe(
        true,
      );
    });

    it('refuses to react on a video whose comments are off', async () => {
      await expect(
        ctx.service.react(access('commenter', { allowComments: false }), VIEWER, COMMENT_ID, '👍'),
      ).rejects.toMatchObject({ status: 403 });
    });

    it('lets a reaction be removed without needing comment rights', async () => {
      // Undoing your own reaction has to keep working even if the owner turns
      // comments off afterwards — otherwise it is stuck on the page forever.
      ctx.db.select.mockReturnValueOnce(queryResult([commentRow()]));
      ctx.db.select.mockReturnValueOnce(queryResult([]));

      await expect(
        ctx.service.unreact(
          access('commenter', { allowComments: false }),
          VIEWER,
          COMMENT_ID,
          '👍',
        ),
      ).resolves.toEqual([]);
    });
  });
});

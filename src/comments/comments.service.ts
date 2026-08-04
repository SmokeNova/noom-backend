import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { SessionUser } from '../auth/auth.service';
import { COMMENT_REACTIONS, type CommentReaction } from '../common/constants/quotas';
import { DRIZZLE, type Database } from '../db/database.module';
import { comments, commentReactions, user as userTable, userProfile, videos } from '../db/schema';
import type { VideoAccessContext } from '../sharing/video-access.guard';
import {
  toAuthor,
  withinEditWindow,
  type CommentResponse,
  type CommentReactionSummary,
} from './comment.response';
import type { CreateCommentInput, UpdateCommentInput } from './dto/comment.dto';

/**
 * Timestamped comments, one level of replies, and a fixed set of reactions (§10).
 *
 * Every method takes the `VideoAccessContext` the guard already resolved rather
 * than a video id, which is what makes "can this person see this video" a
 * question this file never asks and therefore never gets wrong. What it does
 * decide is the narrower question §10.2 poses on top of access: whether someone
 * who may *watch* may also *post*.
 */
@Injectable()
export class CommentsService {
  private readonly logger = new Logger(CommentsService.name);

  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  /**
   * The whole thread, nested one level.
   *
   * Two queries and an assembly pass rather than a recursive CTE: threading is
   * capped at one level by §10.1, the per-video volume is small, and a flat read
   * plus a `Map` is something the next person can hold in their head. Reactions
   * are a second read over the same ids for the same reason — grouping them in
   * SQL would mean a `json_agg` nobody can modify with confidence.
   */
  async list(access: VideoAccessContext, viewer: SessionUser | null): Promise<CommentResponse[]> {
    const rows = await this.db
      .select({
        id: comments.id,
        parentId: comments.parentId,
        body: comments.body,
        timestampMs: comments.timestampMs,
        createdAt: comments.createdAt,
        editedAt: comments.editedAt,
        authorId: comments.authorId,
        authorName: userTable.name,
        authorDisplayName: userProfile.displayName,
      })
      .from(comments)
      .innerJoin(userTable, eq(userTable.id, comments.authorId))
      .leftJoin(userProfile, eq(userProfile.userId, comments.authorId))
      .where(and(eq(comments.videoId, access.video.id), isNull(comments.deletedAt)))
      .orderBy(asc(comments.createdAt));

    if (rows.length === 0) return [];

    const reactions = await this.reactionsFor(
      rows.map((r) => r.id),
      viewer?.id ?? null,
    );

    const isOwner = access.role === 'owner';
    const now = new Date();

    const byId = new Map<string, CommentResponse>();
    for (const row of rows) {
      const mine = viewer?.id === row.authorId;
      byId.set(row.id, {
        id: row.id,
        parentId: row.parentId,
        body: row.body,
        timestampMs: row.timestampMs,
        author: toAuthor(row.authorId, row.authorDisplayName, row.authorName),
        createdAt: row.createdAt.toISOString(),
        editedAt: row.editedAt?.toISOString() ?? null,
        reactions: reactions.get(row.id) ?? [],
        canEdit: mine && withinEditWindow(row.createdAt, now),
        canDelete: mine || isOwner,
        replies: [],
      });
    }

    const roots: CommentResponse[] = [];
    for (const row of rows) {
      const node = byId.get(row.id);
      if (!node) continue;
      const parent = row.parentId ? byId.get(row.parentId) : undefined;
      /**
       * A reply whose parent was deleted is promoted to the top level rather
       * than disappearing with it. The row survives the parent's soft delete
       * (the cascade is on hard deletes only), and dropping it here would lose a
       * comment that was never deleted because of a decision somebody else made.
       */
      if (parent) parent.replies.push(node);
      else roots.push(node);
    }

    return roots;
  }

  /**
   * Posts a comment. Three separate permissions, all checked here:
   *
   *  1. **Signed in.** No anonymous comments — an abuse vector with no
   *     moderation budget behind it (§10.2). The controller's `AuthGuard` is the
   *     enforcement; this method's signature is the reminder.
   *  2. **The owner allows comments** on this video (`allowComments`).
   *  3. **This caller may post**, not merely watch — `role === 'viewer'` is a
   *     `viewer` grant or an anonymous link viewer, and neither may.
   */
  async create(
    access: VideoAccessContext,
    user: SessionUser,
    input: CreateCommentInput,
  ): Promise<CommentResponse> {
    this.assertMayComment(access);

    const parentId = input.parentId ?? null;
    if (parentId) await this.assertRepliableParent(access.video.id, parentId);

    const created = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(comments)
        .values({
          videoId: access.video.id,
          authorId: user.id,
          parentId,
          body: input.body,
          timestampMs: input.timestampMs ?? null,
        })
        .returning();

      /**
       * The denormalized counter moves in the same transaction as the row it
       * counts. The library reads it on every card, and a count maintained
       * afterwards is a count that drifts the first time a request fails between
       * the two writes.
       */
      await tx
        .update(videos)
        .set({ commentCount: sql`${videos.commentCount} + 1` })
        .where(eq(videos.id, access.video.id));

      return row;
    });

    this.logger.log(`Comment ${created.id} posted on video ${access.video.id}`);

    return {
      id: created.id,
      parentId: created.parentId,
      body: created.body,
      timestampMs: created.timestampMs,
      author: toAuthor(user.id, null, user.name),
      createdAt: created.createdAt.toISOString(),
      editedAt: null,
      reactions: [],
      canEdit: true,
      canDelete: true,
      replies: [],
    };
  }

  /** The author, within fifteen minutes. Not the video's owner — see below. */
  async update(
    access: VideoAccessContext,
    user: SessionUser,
    commentId: string,
    input: UpdateCommentInput,
  ): Promise<CommentResponse> {
    const row = await this.requireComment(access.video.id, commentId);

    /**
     * Editing is the author's alone, deliberately asymmetric with deletion. An
     * owner who could rewrite a comment could put words in someone's mouth
     * under their name and their avatar; an owner who deletes one has removed
     * something from their own video, which is moderation.
     */
    if (row.authorId !== user.id) {
      throw new ForbiddenException({
        error: 'not_comment_author',
        message: 'Only the author can edit a comment.',
      });
    }

    if (!withinEditWindow(row.createdAt)) {
      throw new ForbiddenException({
        error: 'edit_window_closed',
        message: 'Comments can only be edited for 15 minutes after posting.',
      });
    }

    const [updated] = await this.db
      .update(comments)
      .set({ body: input.body, editedAt: new Date() })
      .where(eq(comments.id, commentId))
      .returning();

    const reactions = await this.reactionsFor([commentId], user.id);

    return {
      id: updated.id,
      parentId: updated.parentId,
      body: updated.body,
      timestampMs: updated.timestampMs,
      author: toAuthor(user.id, null, user.name),
      createdAt: updated.createdAt.toISOString(),
      editedAt: updated.editedAt?.toISOString() ?? null,
      reactions: reactions.get(commentId) ?? [],
      canEdit: withinEditWindow(updated.createdAt),
      canDelete: true,
      replies: [],
    };
  }

  /**
   * Soft delete, by the author or the video's owner (§10.2).
   *
   * Soft rather than hard so replies survive: a hard delete would cascade
   * through `parent_id` and take other people's comments with it.
   */
  async remove(access: VideoAccessContext, user: SessionUser, commentId: string): Promise<void> {
    const row = await this.requireComment(access.video.id, commentId);

    if (row.authorId !== user.id && access.role !== 'owner') {
      throw new ForbiddenException({
        error: 'not_comment_author',
        message: 'Only the author or the video owner can delete a comment.',
      });
    }

    await this.db.transaction(async (tx) => {
      await tx.update(comments).set({ deletedAt: new Date() }).where(eq(comments.id, commentId));
      await tx
        .update(videos)
        .set({ commentCount: sql`GREATEST(${videos.commentCount} - 1, 0)` })
        .where(eq(videos.id, access.video.id));
    });
  }

  /**
   * Adds a reaction. Idempotent by construction — the composite primary key
   * `(commentId, userId, emoji)` means a second click writes nothing rather
   * than counting twice (§10.3).
   */
  async react(
    access: VideoAccessContext,
    user: SessionUser,
    commentId: string,
    emoji: string,
  ): Promise<CommentReactionSummary[]> {
    this.assertMayComment(access);
    const allowed = this.assertAllowedEmoji(emoji);
    await this.requireComment(access.video.id, commentId);

    await this.db
      .insert(commentReactions)
      .values({ commentId, userId: user.id, emoji: allowed })
      .onConflictDoNothing();

    return (await this.reactionsFor([commentId], user.id)).get(commentId) ?? [];
  }

  async unreact(
    access: VideoAccessContext,
    user: SessionUser,
    commentId: string,
    emoji: string,
  ): Promise<CommentReactionSummary[]> {
    const allowed = this.assertAllowedEmoji(emoji);
    await this.requireComment(access.video.id, commentId);

    await this.db
      .delete(commentReactions)
      .where(
        and(
          eq(commentReactions.commentId, commentId),
          eq(commentReactions.userId, user.id),
          eq(commentReactions.emoji, allowed),
        ),
      );

    return (await this.reactionsFor([commentId], user.id)).get(commentId) ?? [];
  }

  private assertMayComment(access: VideoAccessContext): void {
    if (!access.video.allowComments) {
      throw new ForbiddenException({
        error: 'comments_disabled',
        message: 'Comments are turned off for this video.',
      });
    }
    if (access.role === 'viewer') {
      throw new ForbiddenException({
        error: 'comment_not_allowed',
        message: 'You have view-only access to this video.',
      });
    }
  }

  /**
   * A whitelist, not a validation (§10.3). Free-form emoji input is a Unicode
   * normalization problem — the same picture arrives with and without a
   * variation selector, and the two are different strings to a primary key — so
   * the only values that exist are the six we chose.
   */
  private assertAllowedEmoji(emoji: string): CommentReaction {
    const match = COMMENT_REACTIONS.find((allowed) => allowed === emoji);
    if (!match) {
      throw new BadRequestException({
        error: 'unsupported_reaction',
        message: 'That reaction is not one of the six available.',
      });
    }
    return match;
  }

  /**
   * Scoped to the video the guard let the caller into. Without that `videoId`
   * in the predicate, a comment id from one video would be actionable from
   * another video's route — an IDOR that a 404-on-miss would otherwise hide.
   */
  private async requireComment(videoId: string, commentId: string) {
    const [row] = await this.db
      .select()
      .from(comments)
      .where(
        and(eq(comments.id, commentId), eq(comments.videoId, videoId), isNull(comments.deletedAt)),
      )
      .limit(1);

    if (!row) {
      throw new NotFoundException({ error: 'comment_not_found', message: 'Comment not found.' });
    }
    return row;
  }

  /** One level of threading: a reply's parent must itself be top-level (§10.1). */
  private async assertRepliableParent(videoId: string, parentId: string): Promise<void> {
    const parent = await this.requireComment(videoId, parentId);
    if (parent.parentId !== null) {
      throw new BadRequestException({
        error: 'reply_depth_exceeded',
        message: 'Replies can only be one level deep.',
      });
    }
  }

  private async reactionsFor(
    commentIds: string[],
    viewerId: string | null,
  ): Promise<Map<string, CommentReactionSummary[]>> {
    const out = new Map<string, CommentReactionSummary[]>();
    if (commentIds.length === 0) return out;

    const rows = await this.db
      .select({
        commentId: commentReactions.commentId,
        emoji: commentReactions.emoji,
        userId: commentReactions.userId,
      })
      .from(commentReactions)
      .where(inArray(commentReactions.commentId, commentIds));

    for (const row of rows) {
      const list = out.get(row.commentId) ?? [];
      const existing = list.find((r) => r.emoji === row.emoji);
      if (existing) {
        existing.count += 1;
        existing.mine ||= row.userId === viewerId;
      } else {
        list.push({ emoji: row.emoji, count: 1, mine: row.userId === viewerId });
      }
      out.set(row.commentId, list);
    }

    // Stable order, so a reaction appearing does not reshuffle the row.
    for (const list of out.values()) {
      list.sort(
        (a, b) =>
          COMMENT_REACTIONS.indexOf(a.emoji as CommentReaction) -
          COMMENT_REACTIONS.indexOf(b.emoji as CommentReaction),
      );
    }

    return out;
  }
}

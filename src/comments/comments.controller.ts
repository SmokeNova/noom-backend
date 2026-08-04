import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthGuard } from '../auth/guards/auth.guard';
import { OptionalAuthGuard } from '../auth/guards/optional-auth.guard';
import type { SessionUser } from '../auth/auth.service';
import { RateLimit } from '../ratelimit/ratelimit.decorator';
import { RateLimitGuard } from '../ratelimit/ratelimit.guard';
import { VideoAccess } from '../sharing/decorators/video-access.decorator';
import { VideoAccessGuard, type VideoAccessContext } from '../sharing/video-access.guard';
import type { CommentResponse } from './comment.response';
import { CommentsService } from './comments.service';
import { CreateCommentDto, UpdateCommentDto } from './dto/comment.dto';

/**
 * Comments, all of them slug-scoped and all of them behind `VideoAccessGuard`.
 *
 * §16 puts editing, deleting and reacting on `/comments/:id`, and this does not
 * — every one of them lives under `/watch/:slug/comments` instead. The reason is
 * the guard: a bare `/comments/:id` has no video in its path, so each handler
 * would have to load the comment, find its video, and re-run §9.4 by hand. That
 * is four more places for the truth table to be applied slightly differently.
 * With the slug in the route the guard runs first, every time, and the service
 * scopes every lookup by the video it let the caller into — which is also what
 * makes a comment id from another video a 404 here rather than an IDOR.
 */
@Controller('watch/:slug/comments')
export class CommentsController {
  constructor(private readonly comments: CommentsService) {}

  /** Polled every 15 s by the web app while the tab is focused (§10.4). */
  @Get()
  @UseGuards(OptionalAuthGuard, VideoAccessGuard)
  list(
    @VideoAccess() access: VideoAccessContext,
    @CurrentUser() user: SessionUser | undefined,
  ): Promise<CommentResponse[]> {
    return this.comments.list(access, user ?? null);
  }

  /**
   * `AuthGuard` first: no anonymous comments (§10.2), and the rate limiter's
   * `'user'` scope needs `req.user` to exist before it builds its key.
   * 10 per 5 minutes per user (§14.2).
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(AuthGuard, VideoAccessGuard, RateLimitGuard)
  @RateLimit({ limit: 10, windowSec: 5 * 60, scope: 'user' })
  create(
    @VideoAccess() access: VideoAccessContext,
    @CurrentUser() user: SessionUser,
    @Body() body: CreateCommentDto,
  ): Promise<CommentResponse> {
    return this.comments.create(access, user, body);
  }

  @Patch(':commentId')
  @UseGuards(AuthGuard, VideoAccessGuard)
  update(
    @VideoAccess() access: VideoAccessContext,
    @CurrentUser() user: SessionUser,
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @Body() body: UpdateCommentDto,
  ): Promise<CommentResponse> {
    return this.comments.update(access, user, commentId, body);
  }

  @Delete(':commentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AuthGuard, VideoAccessGuard)
  remove(
    @VideoAccess() access: VideoAccessContext,
    @CurrentUser() user: SessionUser,
    @Param('commentId', ParseUUIDPipe) commentId: string,
  ): Promise<void> {
    return this.comments.remove(access, user, commentId);
  }

  /**
   * `PUT` and `DELETE` on the same path rather than one toggle: a toggle is not
   * idempotent, so a double-tapped button or a retried request would add a
   * reaction and immediately take it away again.
   *
   * The emoji travels percent-encoded in the path and Express decodes it; the
   * service then matches it against the six-value whitelist, so what arrives is
   * either one of ours or a 400.
   */
  @Put(':commentId/reactions/:emoji')
  @UseGuards(AuthGuard, VideoAccessGuard)
  react(
    @VideoAccess() access: VideoAccessContext,
    @CurrentUser() user: SessionUser,
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @Param('emoji') emoji: string,
  ) {
    return this.comments.react(access, user, commentId, emoji);
  }

  @Delete(':commentId/reactions/:emoji')
  @UseGuards(AuthGuard, VideoAccessGuard)
  unreact(
    @VideoAccess() access: VideoAccessContext,
    @CurrentUser() user: SessionUser,
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @Param('emoji') emoji: string,
  ) {
    return this.comments.unreact(access, user, commentId, emoji);
  }
}

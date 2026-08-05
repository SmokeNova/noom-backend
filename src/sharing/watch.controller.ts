import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthGuard } from '../auth/guards/auth.guard';
import { OptionalAuthGuard } from '../auth/guards/optional-auth.guard';
import type { SessionUser } from '../auth/auth.service';
import { RateLimit } from '../ratelimit/ratelimit.decorator';
import { RateLimitGuard } from '../ratelimit/ratelimit.guard';
import { TranscriptsService } from '../transcripts/transcripts.service';
import type { TranscriptResponse } from '../transcripts/transcript.response';
import { VideoAccess } from './decorators/video-access.decorator';
import { ClaimAccessDto, VideoPasswordDto } from './dto/access.dto';
import { VideoAccessGuard, type VideoAccessContext } from './video-access.guard';
import { VideoAccessService } from './video-access.service';
import { WatchService } from './watch.service';
import type { WatchResponse } from './watch.response';

/**
 * The viewer-facing surface, addressed by public slug.
 *
 * **This is a deliberate deviation from §16's `/videos/:slug`.** The owner's
 * routes are `/videos/:id` with a `ParseUUIDPipe`, and Nest matches the first
 * route whose pattern fits: `/videos/<slug>` matches `videos/:id`, the pipe
 * rejects it as a malformed UUID, and no later declaration is ever tried. The
 * two could only share a segment by dropping the pipe and dispatching on the
 * shape of the string inside the handler — which would put the owner's read and
 * a stranger's read behind one discriminator, in the one place this codebase
 * least wants a clever branch. A separate prefix keeps `VideoAccessGuard` on a
 * whole controller instead of on individual handlers, which is exactly the
 * property §9.4 asks for.
 */
@Controller('watch/:slug')
export class WatchController {
  constructor(
    private readonly watch: WatchService,
    private readonly access: VideoAccessService,
    private readonly transcripts: TranscriptsService,
  ) {}

  @Get()
  @UseGuards(OptionalAuthGuard, VideoAccessGuard)
  get(@VideoAccess() access: VideoAccessContext): Promise<WatchResponse> {
    return this.watch.get(access);
  }

  /** A fresh presigned GET, for a page that has outlived the first one (§8.3). */
  @Get('playback')
  @UseGuards(OptionalAuthGuard, VideoAccessGuard)
  playback(@VideoAccess() access: VideoAccessContext) {
    return this.watch.playback(access);
  }

  /**
   * A presigned URL that arrives as a file, for a viewer the owner allowed to
   * keep a copy.
   *
   * Behind the same guard as playback, and it hands back a URL rather than
   * streaming bytes — the recording never passes through this process (§2.4.2),
   * download included.
   */
  @Get('download')
  @UseGuards(OptionalAuthGuard, VideoAccessGuard)
  download(@VideoAccess() access: VideoAccessContext) {
    return this.watch.download(access);
  }

  /**
   * The transcript and its chapters, for anyone the guard let in (§16
   * `GET /videos/:slug/transcript`).
   *
   * Behind the same guard as the video itself, which is the whole point: a
   * transcript is the recording's contents in another form, so a route that
   * handed it out on a slug alone would be a way to read a password-protected
   * video without the password.
   *
   * Separate from `GET /watch/:slug` rather than folded into it. The watch page
   * needs the player and the comments immediately and the transcript only once
   * the panel is opened, and a five-minute transcript is far larger than
   * everything else on that response put together.
   */
  @Get('transcript')
  @UseGuards(OptionalAuthGuard, VideoAccessGuard)
  transcript(@VideoAccess() access: VideoAccessContext): Promise<TranscriptResponse> {
    return this.transcripts.getForViewer(access);
  }

  /**
   * Deliberately **not** behind `VideoAccessGuard`: this is the route someone
   * currently being denied uses to stop being denied, so guarding it with the
   * thing denying them would make the password impossible to submit.
   *
   * 5 attempts per 15 minutes per IP **and** video (§14.2) — the tightest limit
   * in the project, because this is the only endpoint where guessing a secret
   * costs an attacker nothing but a request.
   */
  @Post('password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RateLimitGuard)
  @RateLimit({ limit: 5, windowSec: 15 * 60, scope: 'ip+resource', resourceParam: 'slug' })
  submitPassword(
    @Param('slug') slug: string,
    @Body() body: VideoPasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.watch.submitPassword(slug, body.password, res);
  }

  /**
   * Redeems an invite token (§9.3). Signed in required, and again **not** behind
   * the access guard — the caller has no access yet; claiming is how they get
   * it.
   */
  @Post('invite')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit({ limit: 20, windowSec: 60 * 60, scope: 'user' })
  async claimInvite(
    @CurrentUser() user: SessionUser,
    @Param('slug') slug: string,
    @Body() body: ClaimAccessDto,
  ) {
    const video = await this.watch.requirePlayable(slug);
    return this.access.claim(user, video.id, body.token);
  }
}

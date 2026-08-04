import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthGuard } from '../auth/guards/auth.guard';
import { OptionalAuthGuard } from '../auth/guards/optional-auth.guard';
import type { SessionUser } from '../auth/auth.service';
import { RateLimit } from '../ratelimit/ratelimit.decorator';
import { RateLimitGuard } from '../ratelimit/ratelimit.guard';
import { VideoAccess } from '../sharing/decorators/video-access.decorator';
import { VideoAccessGuard, type VideoAccessContext } from '../sharing/video-access.guard';
import { HeartbeatDto } from './dto/view.dto';
import { ViewsService, type AnalyticsResponse, type ViewSessionResponse } from './views.service';

/** Opening a view session, behind the same access guard as playback itself. */
@Controller('watch/:slug/views')
export class ViewSessionsController {
  constructor(private readonly views: ViewsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OptionalAuthGuard, VideoAccessGuard, RateLimitGuard)
  @RateLimit({ limit: 60, windowSec: 60 * 60, scope: 'user' })
  start(
    @VideoAccess() access: VideoAccessContext,
    @CurrentUser() user: SessionUser | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ViewSessionResponse> {
    return this.views.start(access, user ?? null, req, res);
  }
}

/**
 * Heartbeats, addressed by session id rather than by slug (§16).
 *
 * No `VideoAccessGuard` here, and it is not an omission: the session id is a
 * uuid handed out by a route that *was* guarded, and the service checks that the
 * session belongs to the caller's identity before touching it. Re-running the
 * access check would also mean loading the video on every 15-second tick from
 * every open tab, which is the one thing on this route worth not doing.
 */
@Controller('views')
export class ViewHeartbeatController {
  constructor(private readonly views: ViewsService) {}

  @Post(':viewSessionId/heartbeat')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(OptionalAuthGuard, RateLimitGuard)
  @RateLimit({ limit: 600, windowSec: 60 * 60, scope: 'user' })
  heartbeat(
    @Param('viewSessionId', ParseUUIDPipe) viewSessionId: string,
    @Body() body: HeartbeatDto,
    @CurrentUser() user: SessionUser | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    return this.views.heartbeat(viewSessionId, body, user ?? null, req, res);
  }
}

/** The owner's analytics for their own video (§11.3). Uuid-addressed, like every owner route. */
@Controller('videos/:id/analytics')
@UseGuards(AuthGuard)
export class AnalyticsController {
  constructor(private readonly views: ViewsService) {}

  @Get()
  get(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AnalyticsResponse> {
    return this.views.analytics(user, id);
  }
}

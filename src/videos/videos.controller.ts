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
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthGuard } from '../auth/guards/auth.guard';
import type { SessionUser } from '../auth/auth.service';
import { RateLimit } from '../ratelimit/ratelimit.decorator';
import { RateLimitGuard } from '../ratelimit/ratelimit.guard';
import { CreateVideoDto } from './dto/create-video.dto';
import { ListVideosDto } from './dto/list-videos.dto';
import { UpdateVideoDto } from './dto/update-video.dto';
import { VideosService, type VideoListPage } from './videos.service';
import type { VideoResponse } from './video.response';

/**
 * `AuthGuard` before `RateLimitGuard`, always — the limiter's `'user'` scope
 * reads `req.user`, so the reverse order would silently bucket every signed-in
 * caller by IP instead.
 */
@Controller('videos')
@UseGuards(AuthGuard, RateLimitGuard)
export class VideosController {
  constructor(private readonly videos: VideosService) {}

  @Get()
  list(@CurrentUser() user: SessionUser, @Query() query: ListVideosDto): Promise<VideoListPage> {
    return this.videos.list(user, query);
  }

  /**
   * 20 per hour per user (§14.2). Not a defence against a determined caller —
   * the ten-video quota is that — but it bounds how fast drafts can be opened
   * and abandoned, each of which holds a slot until it is swept.
   */
  @Post()
  @RateLimit({ limit: 20, windowSec: 3600, scope: 'user' })
  create(@CurrentUser() user: SessionUser, @Body() body: CreateVideoDto): Promise<VideoResponse> {
    return this.videos.createDraft(user, body);
  }

  /**
   * Owner-scoped. `GET /videos/:slug` with the full `VideoAccessGuard` — the
   * five-path truth table in §9.4 — is Phase 4; nothing here decides access for
   * anyone but the owner, and a `ParseUUIDPipe` keeps the two route shapes from
   * ever colliding.
   */
  @Get(':id')
  get(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<VideoResponse> {
    return this.videos.getOwned(user, id);
  }

  /**
   * Title, description and the whole sharing model (§9.1) — visibility, the
   * password, the expiry, and the two allow flags.
   *
   * Rate limited because setting a password is an Argon2id hash on a 0.1 CPU
   * instance, and 19 MiB per call is not something an unbounded loop should be
   * able to ask for (§14.2's reasoning for the sign-in limit, applied to the
   * other route that hashes).
   */
  @Patch(':id')
  @RateLimit({ limit: 60, windowSec: 3600, scope: 'user' })
  update(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateVideoDto,
  ): Promise<VideoResponse> {
    return this.videos.update(user, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.videos.softDelete(user, id);
  }
}

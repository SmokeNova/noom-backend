import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthGuard } from '../auth/guards/auth.guard';
import type { SessionUser } from '../auth/auth.service';
import { RateLimit } from '../ratelimit/ratelimit.decorator';
import { RateLimitGuard } from '../ratelimit/ratelimit.guard';
import { CompleteUploadDto, PartUrlsDto } from './dto/upload.dto';
import { UploadService, type PartUrl, type UploadInitResponse } from './upload.service';
import type { VideoResponse } from '../videos/video.response';

/**
 * `POST` on every route including the ones that are arguably reads: each one
 * either mints a credential or changes upload state, and none of them is safe to
 * repeat from a prefetch or a link (§16).
 */
@Controller('videos/:id')
@UseGuards(AuthGuard, RateLimitGuard)
export class UploadController {
  constructor(private readonly upload: UploadService) {}

  @Post('upload/init')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 60, windowSec: 3600, scope: 'user' })
  init(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<UploadInitResponse> {
    return this.upload.init(user, id);
  }

  /**
   * 500 per hour per user (§14.2). Generous because retries are legitimate and
   * a full-length recording is a dozen parts; the real bound on re-minting is
   * `QUOTAS.maxPartUrlMints`, which is per part rather than per hour.
   */
  @Post('upload/part-urls')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 500, windowSec: 3600, scope: 'user' })
  partUrls(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: PartUrlsDto,
  ): Promise<PartUrl[]> {
    return this.upload.partUrls(user, id, body);
  }

  @Post('upload/complete')
  @HttpCode(HttpStatus.OK)
  complete(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CompleteUploadDto,
  ): Promise<VideoResponse> {
    return this.upload.complete(user, id, body);
  }

  @Post('upload/abort')
  @HttpCode(HttpStatus.NO_CONTENT)
  abort(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.upload.abort(user, id);
  }

  @Post('thumbnail-url')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 60, windowSec: 3600, scope: 'user' })
  thumbnailUrl(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ url: string }> {
    return this.upload.thumbnailUrl(user, id);
  }
}

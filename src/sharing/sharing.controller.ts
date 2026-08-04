import {
  Body,
  Controller,
  Delete,
  Get,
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
import { CreateAccessDto } from './dto/access.dto';
import { VideoAccessService, type AccessGrant } from './video-access.service';

/**
 * The owner's half of sharing (§16 SHARING): who is on the access list, adding
 * someone, taking them off again.
 *
 * Owner-only throughout — `VideoAccessService` calls `requireOwned` on every
 * method, which 404s rather than 403s for someone else's video, so this
 * controller cannot be used to find out which video ids exist.
 *
 * There is no `/share-email` route and there will not be one: nothing here sends
 * mail, because there is no domain to send it from (§7.2.1). `create` answers
 * with the invite path and the owner delivers it themselves.
 */
@Controller('videos/:id/access')
@UseGuards(AuthGuard, RateLimitGuard)
export class SharingController {
  constructor(private readonly access: VideoAccessService) {}

  @Get()
  list(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AccessGrant[]> {
    return this.access.list(user, id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RateLimit({ limit: 60, windowSec: 60 * 60, scope: 'user' })
  create(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateAccessDto,
  ): Promise<AccessGrant> {
    return this.access.create(user, id, body);
  }

  @Delete(':grantId')
  @HttpCode(HttpStatus.NO_CONTENT)
  revoke(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('grantId', ParseUUIDPipe) grantId: string,
  ): Promise<void> {
    return this.access.revoke(user, id, grantId);
  }
}

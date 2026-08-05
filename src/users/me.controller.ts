import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthGuard } from '../auth/guards/auth.guard';
import type { SessionUser } from '../auth/auth.service';
import { RateLimit } from '../ratelimit/ratelimit.decorator';
import { RateLimitGuard } from '../ratelimit/ratelimit.guard';
import { CompleteOnboardingDto, UpdatePreferencesDto } from './dto/complete-onboarding.dto';
import { AvatarUploadUrlDto, CommitAvatarDto, UpdateProfileDto } from './dto/profile.dto';
import { UsersService, type MeResponse } from './users.service';

/**
 * `/me` — everything the web app needs about the signed-in user in one call
 * (§16). It is what the Next.js layouts hit on every server render of a
 * protected route, so it is also the point where a stale or forged session
 * cookie becomes a 401.
 *
 * `AuthGuard` before `RateLimitGuard`, always: the limiter's default `'user'`
 * scope reads `req.user`, and a guard order that resolves the session second
 * would silently bucket every signed-in caller by IP instead.
 */
@Controller('me')
@UseGuards(AuthGuard, RateLimitGuard)
export class MeController {
  constructor(private readonly users: UsersService) {}

  @Get()
  getMe(@CurrentUser() user: SessionUser): Promise<MeResponse> {
    return this.users.getMe(user);
  }

  /**
   * Finishes onboarding. Deliberately a named action rather than a general
   * `PATCH /me`: it is one step in a flow with a defined end state, and the
   * thing it changes — `onboardingCompletedAt` — is not a field the client
   * should be able to set to an arbitrary value.
   *
   * 200 rather than 201: it updates the profile row the sign-up hook already
   * created, and answers with the same body as `GET /me` so the caller does not
   * need a second round trip to refresh what it is showing.
   */
  @Post('onboarding')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 20, windowSec: 3600, scope: 'user' })
  completeOnboarding(
    @CurrentUser() user: SessionUser,
    @Body() body: CompleteOnboardingDto,
  ): Promise<MeResponse> {
    return this.users.completeOnboarding(user, body);
  }

  /**
   * The Settings page's saves. Answers with the same `GET /me` body, so the page
   * re-renders from the server's view of the row rather than from what it just
   * sent — which is the difference between a toggle that is on and a toggle that
   * looks on.
   */
  @Patch('preferences')
  @RateLimit({ limit: 60, windowSec: 3600, scope: 'user' })
  updatePreferences(
    @CurrentUser() user: SessionUser,
    @Body() body: UpdatePreferencesDto,
  ): Promise<MeResponse> {
    return this.users.updatePreferences(user, body);
  }

  /** The Account card's display name. No email — see `profile.dto.ts`. */
  @Patch('profile')
  @RateLimit({ limit: 60, windowSec: 3600, scope: 'user' })
  updateProfile(
    @CurrentUser() user: SessionUser,
    @Body() body: UpdateProfileDto,
  ): Promise<MeResponse> {
    return this.users.updateProfile(user, body);
  }

  /**
   * A presigned PUT for a profile picture, and nothing else — no row is written
   * until `PUT /me/avatar` has seen the object land (§8.1's pattern, applied to
   * a much smaller object).
   *
   * 200 rather than 201: it creates nothing here. The limit is tighter than the
   * other writes on this controller because each call mints a capability to
   * write into the bucket, and a picture is something a person changes once in a
   * while rather than twenty times an hour.
   */
  @Post('avatar/upload-url')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 10, windowSec: 3600, scope: 'user' })
  avatarUploadUrl(@CurrentUser() user: SessionUser, @Body() body: AvatarUploadUrlDto) {
    return this.users.avatarUploadUrl(user, body);
  }

  /** Adopts an uploaded object as the avatar, and deletes the one it replaces. */
  @Put('avatar')
  @RateLimit({ limit: 10, windowSec: 3600, scope: 'user' })
  commitAvatar(
    @CurrentUser() user: SessionUser,
    @Body() body: CommitAvatarDto,
  ): Promise<MeResponse> {
    return this.users.commitAvatar(user, body.key);
  }

  /**
   * Back to initials. Answers the full `GET /me` body like every other write
   * here, so the Settings page re-renders from the server's view of the row
   * rather than from what it just asked for.
   */
  @Delete('avatar')
  @RateLimit({ limit: 20, windowSec: 3600, scope: 'user' })
  removeAvatar(@CurrentUser() user: SessionUser): Promise<MeResponse> {
    return this.users.removeAvatar(user);
  }
}

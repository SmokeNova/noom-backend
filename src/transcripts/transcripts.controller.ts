import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthGuard } from '../auth/guards/auth.guard';
import type { SessionUser } from '../auth/auth.service';
import { RateLimit } from '../ratelimit/ratelimit.decorator';
import { RateLimitGuard } from '../ratelimit/ratelimit.guard';
import { AiMetadataDto } from './dto/transcript.dto';
import { TranscriptsService } from './transcripts.service';
import type { TranscriptResponse } from './transcript.response';

/**
 * The owner's AI routes (§16's AI block), all under `/videos/:id`.
 *
 * Declared on its own controller rather than added to `VideosController` so the
 * body-parser exception in `bootstrap.ts` has one route shape to match: the
 * upload here is **raw audio**, not JSON, and it is the only request in the
 * project that is.
 */
@Controller('videos/:id')
@UseGuards(AuthGuard, RateLimitGuard)
export class TranscriptsController {
  constructor(private readonly transcripts: TranscriptsService) {}

  @Get('transcript')
  get(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TranscriptResponse> {
    return this.transcripts.getOwned(user, id);
  }

  /**
   * Takes the extracted audio and starts a generation. **202**, not 200 — see
   * `TranscriptsService.start`.
   *
   * §13.4 asks for "owner-only, and rate limited to 5 per video per hour", and
   * both halves are here: `requireOwned` in the service is the first thing that
   * runs, and the limiter is keyed on the user *and* the video so a burst of
   * retries on one recording cannot spend the daily quota that every other
   * recording shares.
   *
   * The body arrives as a `Buffer` because `bootstrap.ts` installs
   * `express.raw()` for this path. `@Body()` is deliberately not used: the
   * app-wide `ZodValidationPipe` would be handed a Buffer and has nothing
   * sensible to do with one.
   */
  @Post('transcript')
  @HttpCode(HttpStatus.ACCEPTED)
  @RateLimit({ limit: 5, windowSec: 3600, scope: 'user+resource' })
  create(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<TranscriptResponse> {
    const audio = req.body as unknown;

    /**
     * Not a Buffer means the `Content-Type` was not one `express.raw()` was
     * told to accept, so the JSON parser took it — or nothing did. Either way
     * the request never carried audio, and saying that is more use than the
     * `audio.length` of `undefined` it would otherwise fail on.
     */
    if (!Buffer.isBuffer(audio)) {
      throw new BadRequestException({
        error: 'audio_expected',
        message: 'Send the extracted audio as the request body with an audio/* Content-Type.',
      });
    }

    return this.transcripts.start(user, id, audio, req.headers['content-type']);
  }

  @Delete('transcript')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.transcripts.remove(user, id);
  }

  /** Accept or dismiss the suggested title (§12.3). */
  @Post('ai-metadata')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 60, windowSec: 3600, scope: 'user' })
  applyMetadata(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AiMetadataDto,
  ): Promise<{ title: string }> {
    return this.transcripts.applyMetadata(user, id, body);
  }
}

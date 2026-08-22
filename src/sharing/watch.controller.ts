import { Controller, Get, UseGuards } from '@nestjs/common';
import { OptionalAuthGuard } from '../auth/guards/optional-auth.guard';
import type { TranscriptResponse } from '../transcripts/transcript.response';
import { TranscriptsService } from '../transcripts/transcripts.service';
import { VideoAccess } from './decorators/video-access.decorator';
import { VideoAccessGuard, type VideoAccessContext } from './video-access.guard';
import type { WatchResponse } from './watch.response';
import { WatchService } from './watch.service';

@Controller('watch/:slug')
export class WatchController {
  constructor(
    private readonly watch: WatchService,
    private readonly transcripts: TranscriptsService,
  ) {}

  @Get()
  @UseGuards(OptionalAuthGuard, VideoAccessGuard)
  get(@VideoAccess() access: VideoAccessContext): Promise<WatchResponse> {
    return this.watch.get(access);
  }

  @Get('playback')
  @UseGuards(OptionalAuthGuard, VideoAccessGuard)
  playback(@VideoAccess() access: VideoAccessContext) {
    return this.watch.playback(access);
  }

  @Get('download')
  @UseGuards(OptionalAuthGuard, VideoAccessGuard)
  download(@VideoAccess() access: VideoAccessContext) {
    return this.watch.download(access);
  }

  @Get('transcript')
  @UseGuards(OptionalAuthGuard, VideoAccessGuard)
  transcript(@VideoAccess() access: VideoAccessContext): Promise<TranscriptResponse> {
    return this.transcripts.getForViewer(access);
  }
}

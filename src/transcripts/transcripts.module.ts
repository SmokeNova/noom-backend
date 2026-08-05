import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { AuthModule } from '../auth/auth.module';
import { VideosModule } from '../videos/videos.module';
import { TranscriptsController } from './transcripts.controller';
import { TranscriptsService } from './transcripts.service';

/**
 * `TranscriptsService` is exported because the viewer's read lives on
 * `/watch/:slug` — behind `VideoAccessGuard`, which is `SharingModule`'s — while
 * the transcript itself belongs here. `SharingModule` imports this one; the edge
 * runs that way because the guard must own its own routes.
 */
@Module({
  imports: [AuthModule, AiModule, VideosModule],
  controllers: [TranscriptsController],
  providers: [TranscriptsService],
  exports: [TranscriptsService],
})
export class TranscriptsModule {}

import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { StorageModule } from '../storage/storage.module';
import { TranscriptsModule } from '../transcripts/transcripts.module';
import { VideosModule } from '../videos/videos.module';
import { VideoAccessGuard } from './video-access.guard';
import { WatchController } from './watch.controller';
import { WatchService } from './watch.service';

@Module({
  imports: [AuthModule, StorageModule, VideosModule, TranscriptsModule],
  controllers: [WatchController],
  providers: [VideoAccessGuard, WatchService],
  exports: [VideoAccessGuard, WatchService, VideosModule],
})
export class SharingModule {}

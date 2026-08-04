import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { StorageModule } from '../storage/storage.module';
import { TranscriptsModule } from '../transcripts/transcripts.module';
import { VideosModule } from '../videos/videos.module';
import { SharingController } from './sharing.controller';
import { VideoAccessGuard } from './video-access.guard';
import { VideoAccessService } from './video-access.service';
import { VideoPasswordService } from './video-password.service';
import { WatchController } from './watch.controller';
import { WatchService } from './watch.service';

/**
 * Sharing and access control (§9).
 *
 * Exports the guard and the two services because every other viewer-facing
 * module — comments, views — is guarded by the same `VideoAccessGuard` rather
 * than by a check of its own. That is the whole design: one implementation of
 * §9.4, imported, never re-derived.
 */
@Module({
  imports: [AuthModule, StorageModule, VideosModule, TranscriptsModule],
  controllers: [WatchController, SharingController],
  providers: [VideoAccessService, VideoPasswordService, VideoAccessGuard, WatchService],
  /**
   * `VideosModule` is re-exported, and that is load-bearing rather than tidy.
   * A guard named in `@UseGuards(VideoAccessGuard)` is instantiated in the
   * injector of the module declaring the *controller*, so every one of its
   * constructor dependencies has to resolve there — including `VideosService`,
   * which comments and views have no other reason to import. Re-exporting means
   * "importing this module gets you the guard **and** what the guard needs",
   * which is the only version of that contract a consumer can satisfy without
   * knowing the guard's internals.
   */
  exports: [VideoAccessService, VideoPasswordService, VideoAccessGuard, WatchService, VideosModule],
})
export class SharingModule {}

import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { VideosModule } from '../videos/videos.module';
import { FoldersController } from './folders.controller';
import { FoldersService } from './folders.service';

/**
 * Depends on `VideosModule` and never the other way round.
 *
 * `delete-contents` has to soft-delete videos through `VideosService`, which is
 * the only place the quota slot and the global ledger are both settled. The
 * reverse edge — `PATCH /videos/:id { folderId }` needing to know a folder is
 * the caller's — would close the cycle, so `VideosService` asks the question
 * with its own one-row query instead of importing this module back.
 */
@Module({
  imports: [AuthModule, VideosModule],
  controllers: [FoldersController],
  providers: [FoldersService],
  exports: [FoldersService],
})
export class FoldersModule {}

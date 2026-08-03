import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { GovernorModule } from '../governor/governor.module';
import { StorageModule } from '../storage/storage.module';
import { VideosModule } from '../videos/videos.module';
import { UploadController } from './upload.controller';
import { UploadService } from './upload.service';

@Module({
  imports: [AuthModule, StorageModule, GovernorModule, VideosModule],
  controllers: [UploadController],
  providers: [UploadService],
})
export class UploadModule {}

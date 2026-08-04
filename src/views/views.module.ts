import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SharingModule } from '../sharing/sharing.module';
import { VideosModule } from '../videos/videos.module';
import {
  AnalyticsController,
  ViewHeartbeatController,
  ViewSessionsController,
} from './views.controller';
import { ViewsService } from './views.service';

@Module({
  imports: [AuthModule, SharingModule, VideosModule],
  controllers: [ViewSessionsController, ViewHeartbeatController, AnalyticsController],
  providers: [ViewsService],
})
export class ViewsModule {}

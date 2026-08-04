import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SharingModule } from '../sharing/sharing.module';
import { CommentsController } from './comments.controller';
import { CommentsService } from './comments.service';

/**
 * `SharingModule` is imported for `VideoAccessGuard` and nothing else — the
 * whole point being that this module contains no access logic of its own (§9.4).
 */
@Module({
  imports: [AuthModule, SharingModule],
  controllers: [CommentsController],
  providers: [CommentsService],
})
export class CommentsModule {}

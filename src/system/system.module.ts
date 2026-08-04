import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { GovernorModule } from '../governor/governor.module';
import { AdminGuard } from './admin.guard';
import { SystemController } from './system.controller';

@Module({
  imports: [AuthModule, GovernorModule],
  controllers: [SystemController],
  providers: [AdminGuard],
})
export class SystemModule {}

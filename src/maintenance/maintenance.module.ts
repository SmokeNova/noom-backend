import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from '@upstash/redis';
import type { Env } from '../config/env.schema';
import { MAINTENANCE_REDIS } from './maintenance.constants';
import { MaintenanceController } from './maintenance.controller';
import { MaintenanceGuard } from './maintenance.guard';
import { MaintenanceService } from './maintenance.service';

@Module({
  controllers: [MaintenanceController],
  providers: [
    {
      provide: MAINTENANCE_REDIS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): Redis | null => {
        const url = config.get('UPSTASH_REDIS_REST_URL', { infer: true });
        const token = config.get('UPSTASH_REDIS_REST_TOKEN', { infer: true });
        if (!url || !token) return null;

        const timeoutMs = config.get('MAINTENANCE_REDIS_TIMEOUT_MS', { infer: true });
        return new Redis({
          url,
          token,
          retry: false,
          signal: () => AbortSignal.timeout(timeoutMs),
          keepAlive: true,
        });
      },
    },
    MaintenanceService,
    MaintenanceGuard,
  ],
  exports: [MaintenanceService, MaintenanceGuard],
})
export class MaintenanceModule {}

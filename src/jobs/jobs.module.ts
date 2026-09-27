import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { GovernorModule } from '../governor/governor.module';
import { StorageModule } from '../storage/storage.module';
import { VideosModule } from '../videos/videos.module';
import { StorageReconcileJob } from './storage-reconcile.job';
import { StorageSweeperJob } from './storage-sweeper.job';

/**
 * In-process scheduling on `@nestjs/schedule` (§15.3, amended 2026-08-01).
 *
 * No HTTP route and no `CRON_SECRET`, because the API is a long-lived Render
 * process rather than a serverless function. No distributed lock either: the
 * free plan cannot scale past one instance, so there is exactly one scheduler.
 * **If that ever changes, revisit this** — two instances reconciling
 * concurrently would corrupt the byte ledger the jobs exist to protect.
 */
@Module({
  imports: [ScheduleModule.forRoot(), StorageModule, GovernorModule, VideosModule],
  providers: [StorageSweeperJob, StorageReconcileJob],
})
export class JobsModule {}

import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { ErrorReporter } from '../common/observability/error-reporter';
import type { Env } from '../config/env.schema';
import { DRIZZLE, type Database } from '../db/database.module';
import { StorageGovernorService } from '../governor/storage-governor.service';
import { STORAGE_PROVIDER } from '../storage/storage.constants';
import type { StorageProvider } from '../storage/storage.port';
import { rebuildUserCountersSql } from './storage-sweeper.job';

/** Drift past this is a bug in the ledger, not rounding (§2.6.4 step 5). */
const DRIFT_ALERT_BYTES = 100 * 1024 * 1024;

/**
 * The outer safety net (§2.6.4 step 5): make the ledger agree with the bucket,
 * and trip the kill switch on the bucket's authority regardless of what the
 * ledger believes.
 *
 * **This job must not share code with the ledger it audits.** That is the whole
 * point of it — a reconcile built on the governor's own accounting would agree
 * with the governor by construction and catch nothing. So the bucket's real size
 * comes from `bucketUsage()`, a full `ListObjectsV2` walk, and the comparison
 * is arithmetic done here.
 *
 * The plan reached for Cloudflare's GraphQL Analytics API
 * (`r2StorageAdaptiveGroups`). Backblaze has no equivalent, and summing object
 * sizes is provider-agnostic — one Class C transaction per 1000 objects, which
 * at this scale is free and irrelevant.
 *
 * Runs at 03:20 on a six-hour cycle, deliberately offset from the sweeper: a job
 * on its own wake window costs a five-minute Neon window, and the sweeper's
 * releases should have settled before the ledger is measured against them.
 */
@Injectable()
export class StorageReconcileJob {
  private readonly logger = new Logger(StorageReconcileJob.name);
  private readonly budgetBytes: number;

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    private readonly governor: StorageGovernorService,
    config: ConfigService<Env, true>,
    private readonly errors: ErrorReporter = new ErrorReporter(),
  ) {
    this.budgetBytes = config.get('GLOBAL_STORAGE_BUDGET_BYTES', { infer: true });
  }

  @Cron('20 3,9,15,21 * * *', { name: 'storage-reconcile' })
  async reconcile(): Promise<void> {
    this.logger.log('Storage reconcile starting');
    try {
      // 1. Per-user counters, recomputed from the rows they summarise.
      await this.db.execute(rebuildUserCountersSql);

      // 2. The ledger, rebuilt from the same rows.
      const { usedBytes } = await this.governor.rebuildFromRows();

      // 3. The bucket's own answer, which outranks both.
      const usage = await this.storage.bucketUsage();
      await this.governor.recordReconcile(usage.totalBytes, usedBytes);

      const drift = usage.totalBytes - usedBytes;
      const message =
        `Reconcile: bucket ${usage.totalBytes} bytes across ${usage.objectCount} object(s), ` +
        `ledger ${usedBytes}, drift ${drift}, budget ${this.budgetBytes}`;

      if (Math.abs(drift) > DRIFT_ALERT_BYTES) {
        this.errors.captureMessage('Storage ledger drift exceeded the alert threshold', {
          feature: 'storage',
          operation: 'reconcile_drift',
          level: 'error',
        });
        this.logger.error(`${message} — drift over ${DRIFT_ALERT_BYTES} bytes`);
      } else {
        this.logger.log(message);
      }

      // 4. Recover: if occupancy has genuinely fallen back under the trip line,
      //    an automatic pause lifts itself. A manual one never does.
      await this.governor.maybeUntrip();
    } catch (error) {
      this.errors.capture(error, {
        feature: 'storage',
        operation: 'reconcile',
      });
    }
  }
}

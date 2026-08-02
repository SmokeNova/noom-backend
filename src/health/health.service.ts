import { Inject, Injectable, Logger } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../db/database.module';
import { STORAGE_PROVIDER } from '../storage/storage.constants';
import type { StorageProvider } from '../storage/storage.port';

export type DependencyStatus = 'ok' | 'error' | 'skipped';

export interface HealthReport {
  status: 'ok' | 'degraded';
  service: 'noom-api';
  timestamp: string;
  checks: {
    database: { status: DependencyStatus; latencyMs?: number };
    storage: { status: DependencyStatus; latencyMs?: number };
  };
}

/**
 * `GET /health` pings both dependencies rather than just returning 200, because
 * the failure this needs to catch is "the process is up but Neon is unreachable"
 * (§15.2).
 *
 * The storage probe is `ping()` — a `HeadBucket` — because it has to be able to
 * fail. An earlier version headed a key that was not expected to exist and
 * treated `null` as healthy, which meant a missing or misnamed bucket reported
 * `storage: ok`: the 404 for "no such bucket" is indistinguishable from the 404
 * for "no such key" once it has been mapped to `null`.
 */
@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  async check(): Promise<HealthReport> {
    const [database, storage] = await Promise.all([
      this.timed('database', () => this.db.execute(sql`select 1`)),
      this.timed('storage', () => this.storage.ping()),
    ]);

    const status =
      database.status === 'ok' && storage.status === 'ok' ? ('ok' as const) : ('degraded' as const);

    return {
      status,
      service: 'noom-api',
      timestamp: new Date().toISOString(),
      checks: { database, storage },
    };
  }

  private async timed(
    name: string,
    probe: () => Promise<unknown>,
  ): Promise<{ status: DependencyStatus; latencyMs?: number }> {
    const startedAt = Date.now();
    try {
      await probe();
      return { status: 'ok', latencyMs: Date.now() - startedAt };
    } catch (error) {
      this.logger.error(
        `Health probe "${name}" failed`,
        error instanceof Error ? error.stack : error,
      );
      return { status: 'error', latencyMs: Date.now() - startedAt };
    }
  }
}

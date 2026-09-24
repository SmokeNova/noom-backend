import { Inject, Injectable, Logger, type MessageEvent } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Redis } from '@upstash/redis';
import {
  ReplaySubject,
  distinctUntilChanged,
  exhaustMap,
  from,
  map,
  share,
  timer,
  type Observable,
} from 'rxjs';
import type { Env } from '../config/env.schema';
import { MAINTENANCE_REDIS } from './maintenance.constants';

const FAILURE_LOG_INTERVAL_MS = 60_000;

/**
 * Backend authority for the emergency maintenance flag.
 *
 * Every guard and status request comes through this service. A short cache
 * coalesces the burst of API calls produced by one rendered page, while the SSE
 * stream uses one shared poller regardless of how many browser tabs are open.
 * The application never writes the flag, so its Upstash credential can be the
 * read-only token.
 */
@Injectable()
export class MaintenanceService {
  private readonly logger = new Logger(MaintenanceService.name);
  private readonly key: string;
  private readonly pollIntervalMs: number;
  private readonly changes$: Observable<MessageEvent>;
  private cached: { value: boolean; expiresAt: number } | undefined;
  private inFlight: Promise<boolean> | undefined;
  private lastSuccessful: boolean | undefined;
  private lastFailureLogAt = 0;

  constructor(
    @Inject(MAINTENANCE_REDIS) private readonly redis: Redis | null,
    config: ConfigService<Env, true>,
  ) {
    this.key = config.get('MAINTENANCE_REDIS_KEY', { infer: true });
    this.pollIntervalMs = config.get('MAINTENANCE_POLL_INTERVAL_MS', { infer: true });

    this.changes$ = timer(0, this.pollIntervalMs).pipe(
      exhaustMap(() => from(this.isEnabled())),
      distinctUntilChanged(),
      map((maintenance) => ({
        type: 'maintenance',
        data: { maintenance },
        retry: this.pollIntervalMs,
      })),
      share({
        connector: () => new ReplaySubject<MessageEvent>(1),
        resetOnComplete: true,
        resetOnError: true,
        resetOnRefCountZero: true,
      }),
    );
  }

  /** Current state for the global guard and the request-time frontend check. */
  async isEnabled(): Promise<boolean> {
    if (!this.redis) return false;

    const now = Date.now();
    if (this.cached && this.cached.expiresAt > now) return this.cached.value;
    if (this.inFlight) return this.inFlight;

    this.inFlight = this.readFlag().finally(() => {
      this.inFlight = undefined;
    });
    return this.inFlight;
  }

  /** Shared, lazy stream: polling stops after the last SSE client disconnects. */
  changes(): Observable<MessageEvent> {
    return this.changes$;
  }

  private async readFlag(): Promise<boolean> {
    try {
      const raw = await this.redis!.get<unknown>(this.key);
      const value = parseMaintenanceFlag(raw);
      this.lastSuccessful = value;
      this.cached = { value, expiresAt: Date.now() + this.pollIntervalMs };
      return value;
    } catch (error) {
      this.logReadFailure(error);

      // A Redis outage must not create an outage by itself. If this process has
      // already observed maintenance, preserve that last safe state; a fresh
      // process with no successful read fails open so Noom can still operate.
      const fallback = this.lastSuccessful ?? false;
      this.cached = {
        value: fallback,
        expiresAt: Date.now() + this.pollIntervalMs,
      };
      return fallback;
    }
  }

  private logReadFailure(error: unknown): void {
    const now = Date.now();
    if (now - this.lastFailureLogAt < FAILURE_LOG_INTERVAL_MS) return;
    this.lastFailureLogAt = now;
    const detail = error instanceof Error ? error.message : 'unknown Redis error';
    this.logger.error(`Could not read the maintenance flag; using the last known state: ${detail}`);
  }
}

/** Only an explicit true value can activate a global outage. */
export function parseMaintenanceFlag(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  return ['true', '1', 'on'].includes(value.trim().toLowerCase());
}

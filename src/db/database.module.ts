import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { Env } from '../config/env.schema';
import * as schema from './schema';

export const DRIZZLE = Symbol('DRIZZLE');
export const PG_POOL = Symbol('PG_POOL');

export type Database = NodePgDatabase<typeof schema>;

/**
 * Why `pg` and not Drizzle's `neon-http` driver, which the plan originally
 * suggested: the storage governor's admission gate needs a real interactive
 * transaction (`SELECT ... FOR UPDATE` on `app_state`, then conditional
 * writes). `neon-http` is one-statement-per-round-trip and cannot express that;
 * it only offers `db.batch()`. Correctness of the byte ledger is the whole
 * point of §2.6.4, so the driver choice follows from it.
 *
 * Sizing follows from the host. On Render this is one long-lived process that
 * Render's free plan will never scale past a single instance, so a real pool is
 * both possible and worth having — the `max: 1` this used to carry was a
 * serverless workaround for "every warm function instance opens its own
 * connection", and it would now serialise all concurrent requests behind one
 * socket. `max: 5` is sized against 512 MB / 0.1 CPU rather than against Neon,
 * which via the pooled endpoint would tolerate far more.
 *
 * `idleTimeoutMillis` stays short, for a different reason than before. Neon's
 * free plan suspends the compute after 5 idle minutes and bills 100 CU-hours a
 * month; connection activity resets that timer, so a pool that keeps sockets
 * open indefinitely quietly holds the database awake and burns the budget.
 * Closing idle clients after 10 s lets Neon suspend during genuine idleness —
 * which is also why the keep-alive pinger hits `/health/live` and not `/health`
 * (§2.3). Do not add a pool-level keep-alive query here.
 *
 * **`connectionTimeoutMillis` has to outlast a Neon cold start**, and that is
 * the one number here that was wrong. Suspending after 5 idle minutes is the
 * flip side of the paragraph above: the first connection afterwards has to wait
 * for the compute to boot, which was measured at **~27 s** on this project's
 * free-tier instance. At the previous 10 s the pool gave up *before the wake
 * finished* — so the request 500'd, and worse, the next attempt started the
 * whole wake again rather than joining the one already in flight. A quiet
 * database therefore answered a burst of retries with a burst of 500s.
 *
 * 45 s lets the wake complete. Every caller in front of this one still gives up
 * sooner (the web app's proxy at 15 s, its server-side client at 10 s), so a
 * user unlucky enough to be first after an idle period still sees an error —
 * but the connection they paid for is established by the time they retry,
 * instead of being thrown away. Making the *first* request survive as well would
 * mean raising those two ceilings past the platform's own function limit, which
 * is a trade this project cannot make.
 *
 * Point `DATABASE_URL` at Neon's **pooled** endpoint (the `-pooler` host).
 * Note for later: PgBouncer in transaction mode is fine with `FOR UPDATE`
 * (a transaction keeps one server connection start to finish) but hostile to
 * named prepared statements, so don't reach for Drizzle's `.prepare()`.
 */
@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new Pool({
          connectionString: config.get('DATABASE_URL', { infer: true }),
          max: 5,
          // Short on purpose: an idle socket keeps Neon's compute from suspending.
          idleTimeoutMillis: 10_000,
          // Long on purpose: a suspended Neon compute takes ~27 s to wake, and
          // giving up early cancels the wake instead of waiting for it.
          connectionTimeoutMillis: 45_000,
        }),
    },
    {
      provide: DRIZZLE,
      inject: [PG_POOL],
      useFactory: (pool: Pool): Database => drizzle(pool, { schema, casing: 'snake_case' }),
    },
  ],
  exports: [DRIZZLE, PG_POOL],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}

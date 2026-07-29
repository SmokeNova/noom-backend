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
 * The serverless cost is a TCP+TLS handshake per cold invocation. Both are
 * mitigated by pointing `DATABASE_URL` at Neon's **pooled** endpoint (the
 * `-pooler` host) and keeping `max: 1` — one Postgres connection per warm
 * function instance, recycled by PgBouncer rather than by us.
 *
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
          max: 1,
          // A serverless instance can be frozen mid-idle; don't hold a dead socket.
          idleTimeoutMillis: 10_000,
          connectionTimeoutMillis: 10_000,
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

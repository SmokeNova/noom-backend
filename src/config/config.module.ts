import { Global, Module } from '@nestjs/common';
import { ConfigModule as NestConfigModule } from '@nestjs/config';
import { validateEnv } from './env.schema';

/**
 * Global so every module can inject `ConfigService<Env, true>` without
 * re-importing. `validate` runs once at boot — a bad env crashes the process
 * before it can accept a single request.
 */
@Global()
@Module({
  imports: [
    NestConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      // `.env` only matters locally; on Render these arrive as real env vars,
      // set once in the dashboard from the `sync: false` list in `render.yaml`.
      envFilePath: ['.env.local', '.env'],
      /**
       * **Never read `.env` under test.** `test/test-env.ts` declares the whole
       * environment a spec runs in, and until this line the developer's own
       * `.env` was loaded on top of it — so the suite behaved differently on a
       * laptop than in CI, in a way nothing announced.
       *
       * That was harmless while every variable was a connection string to
       * something the specs override anyway. It stopped being harmless with
       * `GENAI_API_KEY`: with a real key present, `npm test` would have made
       * live calls to a metered third-party API.
       */
      ignoreEnvFile: process.env.NODE_ENV === 'test',
      validate: validateEnv,
    }),
  ],
})
export class ConfigModule {}

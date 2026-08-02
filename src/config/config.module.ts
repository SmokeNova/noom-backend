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
      validate: validateEnv,
    }),
  ],
})
export class ConfigModule {}

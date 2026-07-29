import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema';
import { DRIZZLE, type Database } from '../db/database.module';
import { createAuth } from './auth.config';
import { AUTH_INSTANCE } from './auth.constants';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthGuard } from './guards/auth.guard';
import { OptionalAuthGuard } from './guards/optional-auth.guard';

/**
 * Global because the guards are used by every feature module. Exporting the
 * guards (rather than registering them app-wide) keeps public routes public by
 * default and forces each controller to say what it needs.
 */
@Global()
@Module({
  controllers: [AuthController],
  providers: [
    {
      provide: AUTH_INSTANCE,
      inject: [DRIZZLE, ConfigService],
      useFactory: (db: Database, config: ConfigService<Env, true>) =>
        createAuth(db, {
          NODE_ENV: config.get('NODE_ENV', { infer: true }),
          BETTER_AUTH_SECRET: config.get('BETTER_AUTH_SECRET', { infer: true }),
          PUBLIC_ORIGIN: config.get('PUBLIC_ORIGIN', { infer: true }),
          BETTER_AUTH_BASE_PATH: config.get('BETTER_AUTH_BASE_PATH', { infer: true }),
          GOOGLE_CLIENT_ID: config.get('GOOGLE_CLIENT_ID', { infer: true }),
          GOOGLE_CLIENT_SECRET: config.get('GOOGLE_CLIENT_SECRET', { infer: true }),
          GITHUB_CLIENT_ID: config.get('GITHUB_CLIENT_ID', { infer: true }),
          GITHUB_CLIENT_SECRET: config.get('GITHUB_CLIENT_SECRET', { infer: true }),
        }),
    },
    AuthService,
    AuthGuard,
    OptionalAuthGuard,
  ],
  exports: [AUTH_INSTANCE, AuthService, AuthGuard, OptionalAuthGuard],
})
export class AuthModule {}

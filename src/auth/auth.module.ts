import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema';
import { DRIZZLE, type Database } from '../db/database.module';
import { createAuth } from './auth.config';
import { AuthEmailSender } from './auth-email';
import { RateLimitService } from '../ratelimit/ratelimit.service';
import { AUTH_INSTANCE } from './auth.constants';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthGuard } from './guards/auth.guard';
import { OptionalAuthGuard } from './guards/optional-auth.guard';
import { SupportSignInController } from './support/support-sign-in.controller';
import { SupportSignInService } from './support/support-sign-in.service';

/**
 * Global because the guards are used by every feature module. Exporting the
 * guards (rather than registering them app-wide) keeps public routes public by
 * default and forces each controller to say what it needs.
 */
@Global()
@Module({
  controllers: [AuthController, SupportSignInController],
  providers: [
    SupportSignInService,
    {
      provide: AUTH_INSTANCE,
      inject: [DRIZZLE, ConfigService, RateLimitService, SupportSignInService],
      useFactory: (
        db: Database,
        config: ConfigService<Env, true>,
        rateLimit: RateLimitService,
        support: SupportSignInService,
      ) => {
        const env = {
          NODE_ENV: config.get('NODE_ENV', { infer: true }),
          BETTER_AUTH_SECRET: config.get('BETTER_AUTH_SECRET', { infer: true }),
          PUBLIC_ORIGIN: config.get('PUBLIC_ORIGIN', { infer: true }),
          RESEND_API_KEY: config.get('RESEND_API_KEY', { infer: true }),
          AUTH_EMAIL_FROM: config.get('AUTH_EMAIL_FROM', { infer: true }),
        };
        return createAuth(db, env, new AuthEmailSender(env, rateLimit), support);
      },
    },
    AuthService,
    AuthGuard,
    OptionalAuthGuard,
  ],
  exports: [AUTH_INSTANCE, AuthService, AuthGuard, OptionalAuthGuard, SupportSignInService],
})
export class AuthModule {}

import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ZodValidationPipe } from 'nestjs-zod';
import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { CommonModule } from './common/common.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ProxyGuard } from './common/guards/proxy.guard';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { ConfigModule } from './config/config.module';
import { DatabaseModule } from './db/database.module';
import { HealthModule } from './health/health.module';
import { RateLimitModule } from './ratelimit/ratelimit.module';
import { StorageModule } from './storage/storage.module';
import { UsersModule } from './users/users.module';

/**
 * Feature modules (videos, upload, sharing, comments, views, transcripts,
 * folders, cron) land alongside these as each phase in §20 is built. Everything
 * below is the infrastructure they will all depend on.
 */
@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    CommonModule,
    AuthModule,
    UsersModule,
    StorageModule,
    RateLimitModule,
    HealthModule,
  ],
  controllers: [AppController],
  providers: [
    // `ProxyGuard` is app-wide on purpose: it is the one control that must not
    // depend on a developer remembering to add it to a new controller (§2.4.4).
    { provide: APP_GUARD, useClass: ProxyGuard },
    /**
     * Zod is the only validation layer — deliberately *not* class-validator's
     * `ValidationPipe` as well. Running both would break `createZodDto` classes:
     * `ValidationPipe` sees a class with no decorator metadata and, with
     * `whitelist: true`, strips every property off it. Use `.strict()` on request
     * schemas to get whitelist + forbid-unknown-keys behaviour instead.
     */
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}

import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { SentryModule } from '@sentry/nestjs/setup';
import { ZodValidationPipe } from 'nestjs-zod';
import { AiModule } from './ai/ai.module';
import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { CommonModule } from './common/common.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ProxyGuard } from './common/guards/proxy.guard';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { ConfigModule } from './config/config.module';
import { DatabaseModule } from './db/database.module';
import { GovernorModule } from './governor/governor.module';
import { HealthModule } from './health/health.module';
import { JobsModule } from './jobs/jobs.module';
import { MaintenanceGuard } from './maintenance/maintenance.guard';
import { MaintenanceModule } from './maintenance/maintenance.module';
import { RateLimitModule } from './ratelimit/ratelimit.module';
import { SharingModule } from './sharing/sharing.module';
import { StorageModule } from './storage/storage.module';
import { SystemModule } from './system/system.module';
import { TranscriptsModule } from './transcripts/transcripts.module';
import { UploadModule } from './upload/upload.module';
import { UsersModule } from './users/users.module';
import { VideosModule } from './videos/videos.module';
import { ViewsModule } from './views/views.module';

/**
 * Infrastructure is listed before the feature modules that use it so this
 * composition root reads in architectural order. Nest enforces the real edges
 * through each module's own `imports`; this ordering is for maintainers, not a
 * substitute for declaring a dependency.
 */
@Module({
  imports: [
    /**
     * First, and with no `SentryGlobalFilter` alongside it.
     *
     * `instrument.ts` initialises the SDK before anything is imported; this
     * module is what gives it Nest's request lifecycle, so a captured error
     * arrives with the route, the span and the request context attached instead
     * of as a bare stack. The *reporting* stays in `AllExceptionsFilter` — a
     * global filter never re-throws, so a second one would receive nothing, and
     * the one that answers the request is the one that knows the status code.
     * With no `SENTRY_DSN` all of this is inert.
     */
    SentryModule.forRoot(),
    ConfigModule,
    DatabaseModule,
    CommonModule,
    MaintenanceModule,
    AuthModule,
    UsersModule,
    StorageModule,
    GovernorModule,
    VideosModule,
    UploadModule,
    AiModule,
    TranscriptsModule,
    SharingModule,
    ViewsModule,
    SystemModule,
    JobsModule,
    RateLimitModule,
    HealthModule,
  ],
  controllers: [AppController],
  providers: [
    // `ProxyGuard` is app-wide on purpose: it is the one control that must not
    // depend on a developer remembering to add it to a new controller (§2.4.4).
    { provide: APP_GUARD, useClass: ProxyGuard },
    // Run after the proxy secret check so direct callers cannot amplify Redis
    // reads against the publicly resolvable API deployment.
    { provide: APP_GUARD, useClass: MaintenanceGuard },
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

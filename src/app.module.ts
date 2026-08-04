import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ZodValidationPipe } from 'nestjs-zod';
import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { CommentsModule } from './comments/comments.module';
import { CommonModule } from './common/common.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ProxyGuard } from './common/guards/proxy.guard';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { ConfigModule } from './config/config.module';
import { DatabaseModule } from './db/database.module';
import { GovernorModule } from './governor/governor.module';
import { HealthModule } from './health/health.module';
import { JobsModule } from './jobs/jobs.module';
import { RateLimitModule } from './ratelimit/ratelimit.module';
import { SharingModule } from './sharing/sharing.module';
import { StorageModule } from './storage/storage.module';
import { SystemModule } from './system/system.module';
import { UploadModule } from './upload/upload.module';
import { UsersModule } from './users/users.module';
import { VideosModule } from './videos/videos.module';
import { ViewsModule } from './views/views.module';

/**
 * The remaining feature modules (transcripts, folders) land alongside these as
 * each phase in §20 is built. Everything above them is the infrastructure they
 * all depend on.
 */
@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    CommonModule,
    AuthModule,
    UsersModule,
    StorageModule,
    GovernorModule,
    VideosModule,
    UploadModule,
    SharingModule,
    CommentsModule,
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

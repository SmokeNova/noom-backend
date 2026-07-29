import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema';
import { STORAGE_PROVIDER } from './storage.constants';
import { S3StorageProvider } from './s3-storage.provider';
import type { StorageProvider } from './storage.port';

/**
 * Consumers inject `@Inject(STORAGE_PROVIDER) provider: StorageProvider` and
 * never the concrete class, so a second adapter is a change to this factory and
 * nothing else.
 */
@Module({
  providers: [
    {
      provide: STORAGE_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): StorageProvider =>
        new S3StorageProvider({
          provider: config.get('STORAGE_PROVIDER', { infer: true }),
          endpoint: config.get('S3_ENDPOINT', { infer: true }),
          region: config.get('S3_REGION', { infer: true }),
          accessKeyId: config.get('S3_ACCESS_KEY_ID', { infer: true }),
          secretAccessKey: config.get('S3_SECRET_ACCESS_KEY', { infer: true }),
          bucket: config.get('S3_BUCKET', { infer: true }),
          forcePathStyle: config.get('S3_FORCE_PATH_STYLE', { infer: true }),
        }),
    },
  ],
  exports: [STORAGE_PROVIDER],
})
export class StorageModule {}

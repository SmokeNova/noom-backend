import { Module } from '@nestjs/common';
import { StorageGovernorService } from './storage-governor.service';

/**
 * The global byte ledger and kill switch (§2.6.4), exported on its own so every
 * consumer — videos, upload, the jobs, `/system/storage` — shares one instance
 * and therefore one view of `app_state`.
 */
@Module({
  providers: [StorageGovernorService],
  exports: [StorageGovernorService],
})
export class GovernorModule {}

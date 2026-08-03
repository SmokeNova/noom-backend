import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { AuthGuard } from '../auth/guards/auth.guard';
import { QUOTAS } from '../common/constants/quotas';
import { StorageGovernorService } from '../governor/storage-governor.service';
import { AdminGuard } from './admin.guard';

const setUploadsSchema = z.object({ enabled: z.boolean() }).strict();
class SetUploadsDto extends createZodDto(setUploadsSchema) {}

export interface StorageStatusResponse {
  usedBytes: number;
  reservedBytes: number;
  budgetBytes: number;
  warnAtBytes: number;
  tripAtBytes: number;
  uploadsEnabled: boolean;
  uploadsDisabledReason: string | null;
  uploadsDisabledAt: string | null;
  lastReconciledAt: string | null;
  reconciledBytes: number | null;
  reconcileDriftBytes: number | null;
}

/**
 * The operator's view of the storage governor, and the manual override
 * (§2.6.4 step 6, §16 SYSTEM).
 *
 * `AuthGuard` then `AdminGuard`, in that order: the second reads the `req.user`
 * the first attaches, so reversing them would check an operator list against
 * `undefined` on every request.
 */
@Controller('system/storage')
@UseGuards(AuthGuard, AdminGuard)
export class SystemController {
  constructor(private readonly governor: StorageGovernorService) {}

  @Get()
  async status(): Promise<StorageStatusResponse> {
    const state = await this.governor.state();

    return {
      usedBytes: state.storageBytesUsed,
      reservedBytes: state.storageBytesReserved,
      budgetBytes: state.budgetBytes,
      warnAtBytes: Math.round(state.budgetBytes * QUOTAS.storageWarnRatio),
      tripAtBytes: Math.round(state.budgetBytes * QUOTAS.storageTripRatio),
      uploadsEnabled: state.uploadsEnabled,
      uploadsDisabledReason: state.uploadsDisabledReason,
      uploadsDisabledAt: state.uploadsDisabledAt?.toISOString() ?? null,
      lastReconciledAt: state.lastReconciledAt?.toISOString() ?? null,
      reconciledBytes: state.reconciledBytes,
      reconcileDriftBytes: state.reconcileDriftBytes,
    };
  }

  /**
   * The manual switch. Pausing is recorded as `manual`, which is what stops the
   * reconcile job lifting it again the moment occupancy dips — an operator who
   * turned uploads off did so for a reason a job cannot know.
   */
  @Post('uploads')
  @HttpCode(HttpStatus.OK)
  async setUploads(@Body() body: SetUploadsDto): Promise<StorageStatusResponse> {
    await this.governor.setUploadsEnabled(body.enabled, 'manual');
    return this.status();
  }
}

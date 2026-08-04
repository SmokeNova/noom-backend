import { describe, expect, it } from 'vitest';
import { QUOTAS } from '../common/constants/quotas';
import { decideAdmission, isOverTripRatio, isOverWarnRatio } from './admission';

const GIB = 1024 ** 3;
const BUDGET = 8 * GIB;

const ledger = (over: Partial<Parameters<typeof decideAdmission>[0]> = {}) => ({
  storageBytesUsed: 0,
  storageBytesReserved: 0,
  uploadsEnabled: true,
  ...over,
});

describe('decideAdmission', () => {
  it('admits an upload that fits', () => {
    expect(
      decideAdmission(ledger(), { declaredSize: 94 * 1024 * 1024, budgetBytes: BUDGET }),
    ).toEqual({ admitted: true });
  });

  it('refuses everything while the kill switch is off, however much room there is', () => {
    // The switch outranks the arithmetic: an empty bucket with uploads paused
    // still refuses, because "paused" may be a human's decision (§2.6.4 step 6).
    expect(
      decideAdmission(ledger({ uploadsEnabled: false }), { declaredSize: 1, budgetBytes: BUDGET }),
    ).toEqual({ admitted: false, reason: 'storage_paused' });
  });

  /**
   * The single most important assertion in this file. Reserved bytes are
   * promises to in-flight uploads, and counting them alongside delivered bytes
   * is what turns N simultaneous inits from a race into a queue — without it
   * they all read the same "there is room" and all pass.
   */
  it('counts reserved bytes against the budget exactly as used bytes', () => {
    const video = { declaredSize: QUOTAS.maxVideoBytes, budgetBytes: BUDGET };
    const room = BUDGET - QUOTAS.maxVideoBytes;

    // The same last free slot, occupied three different ways. All three fit.
    for (const state of [
      ledger({ storageBytesUsed: room }),
      ledger({ storageBytesReserved: room }),
      ledger({ storageBytesUsed: room - GIB, storageBytesReserved: GIB }),
    ]) {
      expect(decideAdmission(state, video)).toEqual({ admitted: true });
    }

    // ...and one byte more is a refusal in all three shapes, which is the point:
    // a reservation is as good as a stored byte for admission purposes.
    for (const state of [
      ledger({ storageBytesUsed: room + 1 }),
      ledger({ storageBytesReserved: room + 1 }),
      ledger({ storageBytesUsed: room - GIB, storageBytesReserved: GIB + 1 }),
    ]) {
      expect(decideAdmission(state, video)).toEqual({
        admitted: false,
        reason: 'storage_full',
      });
    }
  });

  it('admits an upload that exactly fills the budget', () => {
    expect(
      decideAdmission(ledger({ storageBytesUsed: BUDGET - 1000 }), {
        declaredSize: 1000,
        budgetBytes: BUDGET,
      }),
    ).toEqual({ admitted: true });
  });

  it('refuses a single video over the per-video cap before it looks at the budget', () => {
    // Otherwise a 1 GB "video" would be admitted against an empty 8 GiB budget
    // and only be caught by HeadObject after the bytes had already been stored.
    expect(
      decideAdmission(ledger(), { declaredSize: QUOTAS.maxVideoBytes + 1, budgetBytes: BUDGET }),
    ).toEqual({ admitted: false, reason: 'video_too_large' });
  });

  it('reports a paused switch even when the request is also too large', () => {
    // Order matters for the message the user sees: "uploads are paused" is
    // actionable, "that video is too big" would send them off to re-record.
    expect(
      decideAdmission(ledger({ uploadsEnabled: false }), {
        declaredSize: QUOTAS.maxVideoBytes + 1,
        budgetBytes: BUDGET,
      }),
    ).toEqual({ admitted: false, reason: 'storage_paused' });
  });

  it('honours a shrunken budget, which is how the §20 acceptance test works', () => {
    // "Setting GLOBAL_STORAGE_BUDGET_BYTES to a few MB makes the next upload
    // fail with 507 storage_full before any bytes leave the browser."
    expect(decideAdmission(ledger(), { declaredSize: 4 * 1024 * 1024, budgetBytes: 1024 })).toEqual(
      { admitted: false, reason: 'storage_full' },
    );
  });
});

describe('warn and trip ratios', () => {
  it('warns from the ratio and not before', () => {
    expect(isOverWarnRatio(BUDGET * 0.79, BUDGET, 0.8)).toBe(false);
    expect(isOverWarnRatio(BUDGET * 0.8, BUDGET, 0.8)).toBe(true);
  });

  it('trips at full occupancy', () => {
    expect(isOverTripRatio(BUDGET - 1, BUDGET, 1)).toBe(false);
    expect(isOverTripRatio(BUDGET, BUDGET, 1)).toBe(true);
  });

  it('reads used bytes only — a reservation is not occupancy', () => {
    // Alerting on reservations would page on traffic rather than on a full
    // bucket, and every one of them may still be released.
    expect(isOverWarnRatio(0, BUDGET, 0.8)).toBe(false);
  });
});

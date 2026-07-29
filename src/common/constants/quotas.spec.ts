import { describe, expect, it } from 'vitest';
import { COMMENT_REACTIONS, QUOTAS, RECORDING } from './quotas';

const MIB = 1024 * 1024;
const GIB = 1024 ** 3;

/**
 * These assertions are the arithmetic from §3.1 written down. They exist so that
 * changing one number without re-deriving the others fails loudly rather than
 * quietly putting the project over a free tier.
 */
describe('QUOTAS', () => {
  it('keeps the global budget under the 10 GB free tier with real headroom', () => {
    expect(QUOTAS.globalStorageBudgetBytes).toBe(8 * GIB);
    expect(QUOTAS.globalStorageBudgetBytes).toBeLessThan(10 * 1000 ** 3);
  });

  it('warns before it trips', () => {
    expect(QUOTAS.storageWarnRatio).toBeLessThanOrEqual(QUOTAS.storageTripRatio);
    expect(QUOTAS.storageTripRatio).toBeLessThanOrEqual(1);
  });

  it('lets a per-user allowance fit at least ten users inside the budget', () => {
    const usersAtFullQuota = Math.floor(
      QUOTAS.globalStorageBudgetBytes / QUOTAS.maxTotalBytesPerUser,
    );
    expect(usersAtFullQuota).toBeGreaterThanOrEqual(10);
  });

  it('makes the per-user total reachable by the per-user video count', () => {
    // 10 videos x 150 MB = 1500 MB, comfortably above the 600 MB total, so the
    // total is the binding cap and the count is the secondary one. If this flips,
    // one of the two numbers is doing nothing.
    expect(QUOTAS.maxVideosPerUser * QUOTAS.maxVideoBytes).toBeGreaterThan(
      QUOTAS.maxTotalBytesPerUser,
    );
  });

  it('bounds a full-length recording below the per-video cap', () => {
    const projectedBytes =
      ((RECORDING.videoBitsPerSecond + RECORDING.audioBitsPerSecond) * RECORDING.maxDurationSec) /
      8;

    expect(projectedBytes).toBeLessThan(QUOTAS.maxVideoBytes);
    // ~99 MB at 2.5 Mbps + 128 kbps, against a 150 MB cap.
    expect(projectedBytes / MIB).toBeGreaterThan(90);
  });

  it('agrees with RECORDING on duration and size', () => {
    expect(RECORDING.maxDurationSec).toBe(QUOTAS.maxVideoDurationSec);
    expect(RECORDING.maxBytes).toBe(QUOTAS.maxVideoBytes);
  });

  it('releases an abandoned reservation within the hour', () => {
    expect(QUOTAS.reservationTtlSec).toBe(3600);
  });
});

describe('COMMENT_REACTIONS', () => {
  it('is a fixed whitelist of six, with no duplicates', () => {
    expect(COMMENT_REACTIONS).toHaveLength(6);
    expect(new Set(COMMENT_REACTIONS).size).toBe(6);
  });
});

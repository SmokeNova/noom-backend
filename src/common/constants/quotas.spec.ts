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

  /**
   * There is no per-user byte total any more (see `QUOTAS`), so the per-user
   * allowance is "ten takes at the bitrate we record at". That is the number
   * the global budget has to be sized against — not `maxVideoBytes`, which is
   * a structural ceiling nobody reaches, and which would make this arithmetic
   * pessimistic by 60%.
   */
  const perUserProjectedBytes =
    QUOTAS.maxVideosPerUser *
    (((RECORDING.videoBitsPerSecond + RECORDING.audioBitsPerSecond) * RECORDING.maxDurationSec) /
      8);

  it('lets a per-user allowance fit several users inside the budget', () => {
    const usersAtFullQuota = Math.floor(QUOTAS.globalStorageBudgetBytes / perUserProjectedBytes);
    expect(usersAtFullQuota).toBeGreaterThanOrEqual(8);
  });

  /**
   * The kill switch is what stops a bill, but it stops it by refusing uploads —
   * a state nobody wants to be in. If one user at their full allowance could
   * trip it alone the global budget is not a budget, it is a countdown.
   */
  it('keeps one user at full allowance well clear of tripping the global switch', () => {
    expect(perUserProjectedBytes).toBeLessThan(
      QUOTAS.globalStorageBudgetBytes * QUOTAS.storageWarnRatio,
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

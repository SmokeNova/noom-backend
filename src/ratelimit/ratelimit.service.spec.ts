import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RateLimitService } from './ratelimit.service';

/**
 * The whole point of moving off Redis is that this is now testable without a
 * network, a container or a mock client — so it is tested properly.
 */
describe('RateLimitService', () => {
  let service: RateLimitService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    service = new RateLimitService();
  });

  afterEach(() => {
    service.onModuleDestroy();
    vi.useRealTimers();
  });

  const spend = (key: string, times: number, limit = 3, windowSec = 60) =>
    Array.from({ length: times }, () => service.limit(key, limit, windowSec));

  describe('the window', () => {
    it('allows exactly the budget and then denies', () => {
      const results = spend('a', 4);

      expect(results.map((r) => r.success)).toEqual([true, true, true, false]);
    });

    it('counts down remaining as the budget is spent', () => {
      expect(spend('a', 3).map((r) => r.remaining)).toEqual([2, 1, 0]);
    });

    it('slides: the oldest hit ages out and frees exactly one slot', () => {
      service.limit('a', 3, 60); // t = 0
      vi.advanceTimersByTime(10_000);
      spend('a', 2); // t = 10s
      expect(service.limit('a', 3, 60).success).toBe(false);

      // t = 60.001s — past the first hit's window, but not the other two.
      vi.advanceTimersByTime(50_001);
      expect(service.limit('a', 3, 60).success).toBe(true);
      expect(service.limit('a', 3, 60).success).toBe(false);
    });

    it('points reset at the moment the next slot frees, not the end of the newest window', () => {
      const t0 = Date.now();
      service.limit('a', 3, 60);
      vi.advanceTimersByTime(20_000);

      expect(service.limit('a', 3, 60).reset).toBe(t0 + 60_000);
    });
  });

  /**
   * The failure mode this guards against is subtle and self-inflicted: if a
   * denied request were recorded, an aggressive client retrying in a loop would
   * keep pushing its own window forward and stay locked out forever.
   */
  it('does not let a rejected request extend the lockout', () => {
    spend('a', 3); // budget spent at t = 0

    vi.advanceTimersByTime(30_000);
    spend('a', 5); // an aggressive retry loop, every one of them rejected

    vi.advanceTimersByTime(31_000); // t = 61s: the original three have aged out
    expect(service.limit('a', 3, 60).success).toBe(true);
  });

  it('gives each identifier its own budget', () => {
    spend('a', 3);

    expect(service.limit('b', 3, 60).success).toBe(true);
  });

  describe('memory', () => {
    /**
     * A long-lived process, unlike a serverless invocation, keeps whatever it
     * accumulates. IP-scoped keys are attacker-controlled, so an unbounded map
     * here would be a slow OOM on a 512 MB instance rather than a leak nobody
     * notices.
     */
    it('collects windows that have expired, without being asked', () => {
      for (let i = 0; i < 500; i++) service.limit(`key_${i}`, 3, 60);
      expect(service.size).toBe(500);

      vi.advanceTimersByTime(61_000); // one sweep tick past every window
      expect(service.size).toBe(0);
    });

    it('caps the number of tracked identifiers even when every window is live', () => {
      for (let i = 0; i < 20_500; i++) service.limit(`key_${i}`, 3, 3600);

      expect(service.size).toBeLessThanOrEqual(20_000);
    });
  });
});

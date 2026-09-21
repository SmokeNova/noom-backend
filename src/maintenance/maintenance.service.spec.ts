import type { ConfigService } from '@nestjs/config';
import type { Redis } from '@upstash/redis';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../config/env.schema';
import { MaintenanceService, parseMaintenanceFlag } from './maintenance.service';

function config(): ConfigService<Env, true> {
  const values = {
    MAINTENANCE_REDIS_KEY: 'noom:maintenance',
    MAINTENANCE_POLL_INTERVAL_MS: 10_000,
  };
  return {
    get: vi.fn((key: keyof typeof values) => values[key]),
  } as unknown as ConfigService<Env, true>;
}

function serviceWith(get: ReturnType<typeof vi.fn>): MaintenanceService {
  return new MaintenanceService({ get } as unknown as Redis, config());
}

describe('parseMaintenanceFlag', () => {
  it.each([true, 1, 'true', ' TRUE ', '1', 'on'])('enables maintenance for %j', (value) => {
    expect(parseMaintenanceFlag(value)).toBe(true);
  });

  it.each([false, 0, null, undefined, '', 'false', 'yes', {}, []])(
    'keeps maintenance off for %j',
    (value) => expect(parseMaintenanceFlag(value)).toBe(false),
  );
});

describe('MaintenanceService', () => {
  afterEach(() => vi.useRealTimers());

  it('is disabled when Redis is not configured', async () => {
    await expect(new MaintenanceService(null, config()).isEnabled()).resolves.toBe(false);
  });

  it('reads only the configured key', async () => {
    const get = vi.fn().mockResolvedValue(true);
    await expect(serviceWith(get).isEnabled()).resolves.toBe(true);
    expect(get).toHaveBeenCalledWith('noom:maintenance');
  });

  it('coalesces requests within the polling window', async () => {
    vi.useFakeTimers();
    const get = vi.fn().mockResolvedValue(false);
    const service = serviceWith(get);

    await Promise.all([service.isEnabled(), service.isEnabled(), service.isEnabled()]);
    await service.isEnabled();
    expect(get).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(10_001);
    await service.isEnabled();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('fails open before any successful Redis read', async () => {
    const get = vi.fn().mockRejectedValue(new Error('network down'));
    const service = serviceWith(get);
    await expect(service.isEnabled()).resolves.toBe(false);
    await expect(service.isEnabled()).resolves.toBe(false);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('preserves the last known maintenance state during a Redis outage', async () => {
    vi.useFakeTimers();
    const get = vi
      .fn()
      .mockResolvedValueOnce(true)
      .mockRejectedValueOnce(new Error('network down'));
    const service = serviceWith(get);

    await expect(service.isEnabled()).resolves.toBe(true);
    await vi.advanceTimersByTimeAsync(10_001);
    await expect(service.isEnabled()).resolves.toBe(true);
  });
});

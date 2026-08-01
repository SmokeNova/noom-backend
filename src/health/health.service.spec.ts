import { Logger } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Database } from '../db/database.module';
import type { StorageProvider } from '../storage/storage.port';
import { HealthService } from './health.service';

function build(dbFails = false, storageFails = false) {
  const db = {
    execute: vi.fn(
      dbFails ? () => Promise.reject(new Error('neon unreachable')) : () => Promise.resolve([]),
    ),
  } as unknown as Database;

  const storage = {
    ping: vi.fn(
      storageFails
        ? () => Promise.reject(new Error('403 cap_exceeded'))
        : () => Promise.resolve(undefined),
    ),
    // Present so a probe that reverts to `head()` fails this suite rather than
    // silently passing on a stub that resolves null for everything.
    head: vi.fn(() => Promise.resolve(null)),
  } as unknown as StorageProvider;

  return { service: new HealthService(db, storage), db, storage };
}

describe('HealthService', () => {
  beforeEach(() => {
    // The service logs failed probes on purpose; keep the suite output clean.
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  });

  it('reports ok when both dependencies answer', async () => {
    const { service } = build();
    const report = await service.check();

    expect(report.status).toBe('ok');
    expect(report.service).toBe('noom-api');
    expect(report.checks.database.status).toBe('ok');
    expect(report.checks.storage.status).toBe('ok');
  });

  it('includes a latency figure per probe', async () => {
    const { service } = build();
    const report = await service.check();

    expect(report.checks.database.latencyMs).toBeTypeOf('number');
    expect(report.checks.storage.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('returns an ISO timestamp', async () => {
    const { service } = build();
    const { timestamp } = await service.check();
    expect(new Date(timestamp).toISOString()).toBe(timestamp);
  });

  it('degrades when the database is unreachable but still answers', async () => {
    // The point of the endpoint: a live process with a dead dependency must not
    // look healthy, and must not throw either.
    const { service } = build(true, false);
    const report = await service.check();

    expect(report.status).toBe('degraded');
    expect(report.checks.database.status).toBe('error');
    expect(report.checks.storage.status).toBe('ok');
  });

  it('degrades when storage is unreachable', async () => {
    const { service } = build(false, true);
    const report = await service.check();

    expect(report.status).toBe('degraded');
    expect(report.checks.storage.status).toBe('error');
  });

  it('reports both as failed when everything is down', async () => {
    const { service } = build(true, true);
    const report = await service.check();

    expect(report.status).toBe('degraded');
    expect(report.checks.database.status).toBe('error');
    expect(report.checks.storage.status).toBe('error');
  });

  /**
   * Regression guard. Probing with `head()` reported `storage: ok` against a
   * bucket that did not exist, because `head()` maps 404 to `null` and a
   * missing bucket 404s exactly like a missing key.
   */
  it('probes storage at the bucket level, not with a key head', async () => {
    const { service, storage } = build();
    await service.check();

    expect(storage.ping).toHaveBeenCalledTimes(1);
    expect(storage.head).not.toHaveBeenCalled();
  });
});

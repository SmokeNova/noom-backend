import { HttpStatus } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HealthController } from './health.controller';
import { HealthService, type HealthReport } from './health.service';

const OK: HealthReport = {
  status: 'ok',
  service: 'noom-api',
  timestamp: '2026-07-30T00:00:00.000Z',
  checks: {
    database: { status: 'ok', latencyMs: 12 },
    storage: { status: 'ok', latencyMs: 40 },
  },
};

const DEGRADED: HealthReport = {
  ...OK,
  status: 'degraded',
  checks: { database: { status: 'error' }, storage: { status: 'ok', latencyMs: 40 } },
};

async function build(
  report: HealthReport,
): Promise<{ controller: HealthController; check: ReturnType<typeof vi.fn> }> {
  const check = vi.fn().mockResolvedValue(report);
  const module: TestingModule = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [{ provide: HealthService, useValue: { check } }],
  }).compile();

  return { controller: module.get(HealthController), check };
}

describe('HealthController', () => {
  let res: Response;

  beforeEach(() => {
    res = { status: vi.fn().mockReturnThis() } as unknown as Response;
  });

  describe('liveness', () => {
    /**
     * The assertion that protects the Neon budget. `/health/live` is hit every
     * 10 minutes forever; if it ever grows a dependency probe, the compute
     * never suspends and the free plan's 100 CU-hours are gone mid-month
     * (§2.3). A reviewer adding "just a quick DB check" here breaks this test.
     */
    it('touches no dependency at all', async () => {
      const { controller, check } = await build(OK);

      controller.live();

      expect(check).not.toHaveBeenCalled();
    });

    it('reports the process as alive, with uptime', async () => {
      const { controller } = await build(OK);

      const report = controller.live();

      expect(report.status).toBe('alive');
      expect(report.service).toBe('noom-api');
      expect(report.uptimeSeconds).toBeGreaterThanOrEqual(0);
      expect(Date.parse(report.timestamp)).not.toBeNaN();
    });

    it('is synchronous, so a pinger cannot be held open by a slow dependency', async () => {
      const { controller } = await build(OK);

      expect(controller.live()).not.toBeInstanceOf(Promise);
    });
  });

  it('returns the report unchanged when healthy', async () => {
    const { controller } = await build(OK);
    await expect(controller.check(res)).resolves.toEqual(OK);
  });

  it('leaves the status at 200 when healthy', async () => {
    const { controller } = await build(OK);
    await controller.check(res);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('answers 503 when a dependency is down', async () => {
    const { controller } = await build(DEGRADED);
    await controller.check(res);
    expect(res.status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
  });

  it('still returns the body on 503, so a monitor can see which probe failed', async () => {
    const { controller } = await build(DEGRADED);
    const report = await controller.check(res);
    expect(report.checks.database.status).toBe('error');
  });
});

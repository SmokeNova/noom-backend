import { ServiceUnavailableException, type ExecutionContext } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { MaintenanceGuard } from './maintenance.guard';
import type { MaintenanceService } from './maintenance.service';

function contextFor(path: string): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ path, url: path }) }),
  } as unknown as ExecutionContext;
}

function guardWith(enabled: boolean): MaintenanceGuard {
  return new MaintenanceGuard({
    isEnabled: vi.fn().mockResolvedValue(enabled),
  } as unknown as MaintenanceService);
}

describe('MaintenanceGuard', () => {
  it('allows ordinary requests while maintenance is off', async () => {
    await expect(guardWith(false).canActivate(contextFor('/videos'))).resolves.toBe(true);
  });

  it('returns the stable 503 maintenance response while enabled', async () => {
    const promise = guardWith(true).canActivate(contextFor('/videos'));
    await expect(promise).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(promise).rejects.toMatchObject({
      response: {
        statusCode: 503,
        error: 'maintenance_mode',
      },
    });
  });

  it.each(['/health', '/health/live', '/maintenance/status', '/maintenance/events'])(
    'always permits the operational endpoint %s',
    async (path) => {
      await expect(guardWith(true).canActivate(contextFor(path))).resolves.toBe(true);
    },
  );

  it('does not exempt a similar-looking application route', async () => {
    await expect(
      guardWith(true).canActivate(contextFor('/videos/maintenance')),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request } from 'express';
import { MAINTENANCE_EXEMPT_PATHS, MAINTENANCE_MESSAGE } from './maintenance.constants';
import { MaintenanceService } from './maintenance.service';

@Injectable()
export class MaintenanceGuard implements CanActivate {
  constructor(private readonly maintenance: MaintenanceService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const path = req.path ?? req.url ?? '';

    if (MAINTENANCE_EXEMPT_PATHS.some((prefix) => isPathWithin(path, prefix))) return true;
    if (!(await this.maintenance.isEnabled())) return true;

    throw new ServiceUnavailableException({
      statusCode: 503,
      error: 'maintenance_mode',
      message: MAINTENANCE_MESSAGE,
    });
  }
}

function isPathWithin(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`);
}

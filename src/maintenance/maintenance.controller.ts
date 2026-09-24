import { Controller, Get, Header, Sse, type MessageEvent } from '@nestjs/common';
import { interval, map, merge, type Observable } from 'rxjs';
import { MaintenanceService } from './maintenance.service';

const HEARTBEAT_INTERVAL_MS = 15_000;

@Controller('maintenance')
export class MaintenanceController {
  constructor(private readonly maintenance: MaintenanceService) {}

  @Get('status')
  @Header('Cache-Control', 'no-store, max-age=0')
  async status(): Promise<{ maintenance: boolean }> {
    return { maintenance: await this.maintenance.isEnabled() };
  }

  @Sse('events')
  @Header('Cache-Control', 'no-store, no-transform')
  @Header('X-Accel-Buffering', 'no')
  events(): Observable<MessageEvent> {
    const heartbeat = interval(HEARTBEAT_INTERVAL_MS).pipe(
      map(() => ({ type: 'heartbeat', data: {} }) satisfies MessageEvent),
    );
    return merge(this.maintenance.changes(), heartbeat);
  }
}

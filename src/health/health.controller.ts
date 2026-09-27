import { Controller, Get, HttpCode, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { HealthService, type HealthReport } from './health.service';

export interface LivenessReport {
  status: 'alive';
  service: 'noom-api';
  timestamp: string;
  uptimeSeconds: number;
}

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  /**
   * Liveness — "is this process running?" — and **deliberately nothing more**.
   *
   * This is the endpoint the keep-alive pinger hits every 10 minutes to stop
   * Render spinning the free instance down after 15 idle minutes (§2.3), and
   * the one Render itself polls as the service health check.
   *
   * It must not touch Postgres, and that is not a micro-optimisation. Neon's
   * free plan allows 100 CU-hours per month and suspends the compute after 5
   * idle minutes; querying it every 10 minutes would hold it awake around the
   * clock, which at the 0.25 CU minimum is ~186 CU-hours a month. The
   * keep-alive that rescues the API would exhaust the database about halfway
   * through it. Deep checks live on `/health` below, which is polled by humans
   * and dashboards rather than by a robot on a timer.
   *
   * Pointing Render's health check here matters for a second reason: a
   * dependency-aware check answers 503 whenever Neon happens to be asleep, and
   * Render reads that as a failed deploy and rolls back a healthy release.
   */
  @Get('live')
  @HttpCode(HttpStatus.OK)
  live(): LivenessReport {
    return {
      status: 'alive',
      service: 'noom-api',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
    };
  }

  /**
   * Readiness. Returns 200 when everything answers and **503 when a dependency
   * is down**, so an uptime monitor can watch the status code rather than parse
   * the body. The body comes back either way — that is what makes it useful for
   * the status widget on the portfolio page (§15.2).
   *
   * Every call wakes Neon if it is suspended. That is correct for a readiness
   * probe and exactly why this one is not on a schedule — see `live()`.
   */
  @Get()
  @HttpCode(HttpStatus.OK)
  async check(@Res({ passthrough: true }) res: Response): Promise<HealthReport> {
    const report = await this.healthService.check();
    if (report.status !== 'ok') {
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
    }
    return report;
  }
}

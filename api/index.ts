// Must be first — Sentry patches modules as they load.
import '../src/instrument';

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Express } from 'express';
import { createExpressApp } from '../src/bootstrap';

/**
 * Vercel serverless entrypoint (§2.3).
 *
 * The app instance is cached at module scope so a warm invocation skips the
 * whole Nest bootstrap — that is what keeps cold starts at ~200–400 ms instead
 * of Render's 30–50 s spin-up.
 *
 * This works because **no request here ever handles video bytes**: the browser
 * uploads to and streams from object storage directly via presigned URLs, so
 * every call is a short metadata operation, well inside Vercel Hobby's 10 s
 * function limit.
 *
 * The trade-off, stated honestly: no long-lived process. That rules out
 * `@nestjs/schedule` cron, in-memory caches, and queue workers. Nothing in the
 * feature list needs them — scheduled jobs run as Vercel Cron hitting a
 * `CRON_SECRET`-guarded route instead (§15.3).
 */
let cached: Promise<Express> | undefined;

function app(): Promise<Express> {
  cached ??= createExpressApp();
  return cached;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const server = await app();
  server(req as never, res as never);
}

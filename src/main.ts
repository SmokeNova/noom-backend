// Must be first — Sentry patches modules as they load (see instrument.ts).
import './instrument';

import { Logger } from '@nestjs/common';
import { createExpressApp } from './bootstrap';

/**
 * The entrypoint, in every environment (§2.3).
 *
 * This is a long-lived Node process — `node dist/main.js` on Render — not a
 * serverless function. That is the point of the hosting change: the app boots
 * once and stays booted, so a real connection pool, in-process scheduled jobs
 * and requests that outlive a 10-second function limit are all available again.
 *
 * Two Render-specific details, both of which fail in a way that reads as "the
 * deploy hangs" rather than as an error:
 *
 * - **Host `0.0.0.0`.** Render's docs are explicit: every web service must bind
 *   to a port on host `0.0.0.0`. Omitting the host works locally but binds
 *   somewhere Render's proxy cannot reach, and the deploy sits at "in progress"
 *   until it times out.
 * - **Port from the environment.** Render injects `PORT` (10000 by default) and
 *   routes to it. The 4000 fallback is for local development only, where the
 *   Next.js web app owns 3000.
 */
async function bootstrap(): Promise<void> {
  const server = await createExpressApp();
  const port = Number(process.env.PORT ?? 4000);

  server.listen(port, '0.0.0.0', () => {
    Logger.log(`Noom API listening on 0.0.0.0:${port}`, 'Bootstrap');
  });
}

void bootstrap();

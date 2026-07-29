// Must be first — Sentry patches modules as they load (see instrument.ts).
import './instrument';

import { Logger } from '@nestjs/common';
import { createExpressApp } from './bootstrap';

/**
 * Local development server. Production runs the same app through
 * `api/index.ts`, which shares `createExpressApp()` so the two configurations
 * cannot drift.
 */
async function bootstrap(): Promise<void> {
  const server = await createExpressApp();
  const port = Number(process.env.PORT ?? 3001);

  server.listen(port, () => {
    Logger.log(`Noom API listening on http://localhost:${port}`, 'Bootstrap');
  });
}

void bootstrap();

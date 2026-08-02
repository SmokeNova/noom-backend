import { INestApplication, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AUTH_BASE_PATH } from './auth/auth.constants';
import { requestIdMiddleware } from './common/request-id.middleware';

/**
 * One place that configures the Nest app, shared by `main.ts` and the e2e
 * suite, so the process under test can never drift from the deployed one on
 * security middleware.
 */
export function configureApp(app: INestApplication): INestApplication {
  // First, so even a router-level 404 carries an id it can be traced by.
  app.use(requestIdMiddleware);

  app.use(
    helmet({
      // This is a JSON API behind a proxy; a browser never renders anything from
      // this origin, so the interesting CSP belongs in the Next.js app.
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );

  /**
   * No CORS, deliberately. The browser only ever talks to the web origin, which
   * proxies to us server-to-server (§2.4.2) — so a browser request arriving here
   * means the proxy was bypassed, and it should fail loudly rather than be
   * quietly allowed.
   */
  app.enableCors({ origin: false });

  // The API deployment is publicly resolvable; keep it out of search results.
  app.use((_req: express.Request, res: express.Response, next: express.NextFunction) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  // Load-bearing now that this is a long-lived process: Render sends SIGTERM
  // before replacing the instance on every deploy, and this is what gives
  // `DatabaseModule.onApplicationShutdown` a chance to drain the pool instead
  // of leaving Neon to time out abandoned connections.
  app.enableShutdownHooks();
  return app;
}

/**
 * Better Auth reads the raw request stream, so the body parser must not consume
 * it first. Express skips `json()` for `/auth/*` and lets Better Auth handle it.
 *
 * The prefix comes from `AUTH_BASE_PATH` rather than a literal: it is the same
 * value Better Auth routes on, and a copy that drifted out of step would not
 * fail loudly — auth requests would arrive with their body already consumed and
 * the handler would hang.
 */
function installBodyParsers(server: Express): void {
  const isAuthRoute = (url: string) => url.startsWith(AUTH_BASE_PATH);

  server.use((req, res, next) =>
    isAuthRoute(req.url) ? next() : express.json({ limit: '256kb' })(req, res, next),
  );
  server.use((req, res, next) =>
    isAuthRoute(req.url)
      ? next()
      : express.urlencoded({ extended: true, limit: '256kb' })(req, res, next),
  );
}

/**
 * Builds the fully configured Express app without listening on a port. Kept
 * separate from `main.ts` so tests can drive the same app through Supertest,
 * and so `main.ts` stays small enough to read as the deployment contract.
 */
export async function createExpressApp(): Promise<Express> {
  const server = express();

  // Required for `getClientIp` and for correct `secure` cookie detection — every
  // request reaches us through the Next.js proxy, never directly.
  server.set('trust proxy', true);
  installBodyParsers(server);

  const app = await NestFactory.create(AppModule, new ExpressAdapter(server), {
    bodyParser: false,
    logger: ['error', 'warn', 'log'],
  });

  configureApp(app);
  await app.init();

  Logger.log('Nest application initialised', 'Bootstrap');
  return server;
}

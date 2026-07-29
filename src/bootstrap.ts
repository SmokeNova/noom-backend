import { INestApplication, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { requestIdMiddleware } from './common/request-id.middleware';

/**
 * One place that configures the Nest app, shared by the local server
 * (`main.ts`) and the Vercel function (`api/index.ts`), so the two can never
 * drift on security middleware.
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

  app.enableShutdownHooks();
  return app;
}

/**
 * Better Auth reads the raw request stream, so the body parser must not consume
 * it first. Express skips `json()` for `/auth/*` and lets Better Auth handle it.
 */
function installBodyParsers(server: Express): void {
  const isAuthRoute = (url: string) => url.startsWith('/auth');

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
 * Builds the Express app that Vercel invokes. Kept separate from `main.ts` so the
 * serverless entrypoint can cache the result across warm invocations.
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

import { INestApplication, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AUTH_BASE_PATH } from './auth/auth.constants';
import { ADMIN_SUPPORT_PATH } from './auth/support/support-signature';
import { requestIdMiddleware } from './common/request-id.middleware';
import { MAX_AUDIO_BYTES } from './transcripts/transcripts.constants';

/**
 * One place that configures the Nest app, shared by `main.ts` and the e2e
 * suite, so the process under test can never drift from the deployed one on
 * security middleware **or on how bodies are parsed**.
 *
 * The body parsers used to be installed on the raw Express instance inside
 * `createExpressApp`, which the e2e suite does not use — so the suite ran with
 * Nest's defaults and could not have caught a parser mistake at all. That was
 * invisible while every route took JSON; it stopped being invisible the moment
 * one route started taking bytes.
 *
 * Both callers therefore pass `bodyParser: false` to Nest and let this function
 * do it. `app.use()` here lands before the router, because Nest mounts routes
 * during `init()` and both callers configure first.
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

  installBodyParsers(app);

  // Load-bearing now that this is a long-lived process: Render sends SIGTERM
  // before replacing the instance on every deploy, and this is what gives
  // `DatabaseModule.onApplicationShutdown` a chance to drain the pool instead
  // of leaving Neon to time out abandoned connections.
  app.enableShutdownHooks();
  return app;
}

/**
 * `POST /videos/<uuid>/transcript` — the one route in the project whose body is
 * bytes rather than JSON (§12).
 *
 * Matched on the path here rather than by letting `express.raw()` see every
 * request with an `audio/*` content type, because the two rules are not the
 * same: the second would raise the body limit for *any* handler a caller
 * chooses to label as audio, and the whole reason there is a limit is that this
 * process has 512 MB.
 */
const TRANSCRIPT_AUDIO_ROUTE =
  /^\/videos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/transcript(?:\?|$)/i;

export function isTranscriptAudioUpload(method: string, url: string): boolean {
  return method === 'POST' && TRANSCRIPT_AUDIO_ROUTE.test(url);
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
function installBodyParsers(app: INestApplication): void {
  const isAuthRoute = (url: string) => url.startsWith(AUTH_BASE_PATH);

  /**
   * First, so the JSON parser below never sees an audio body.
   *
   * The limit is `MAX_AUDIO_BYTES + 1` rather than the constant itself, and the
   * extra byte is deliberate: at exactly the limit Express answers with its own
   * `entity.too.large`, which is a 413 with no `error` code the web app can
   * branch on. One byte of slack lets an over-sized body reach the service,
   * which refuses it with the project's error shape — and the parser stays as
   * the backstop for anything genuinely enormous.
   */
  const raw = express.raw({ type: 'audio/*', limit: MAX_AUDIO_BYTES + 1 });
  const signedJson = express.raw({ type: 'application/json', limit: '2kb', inflate: false });
  const json = express.json({ limit: '256kb' });
  const urlencoded = express.urlencoded({ extended: true, limit: '256kb' });

  app.use((req: express.Request, res: express.Response, next: express.NextFunction) =>
    req.method === 'POST' && ADMIN_SUPPORT_PATH.test(req.path)
      ? signedJson(req, res, next)
      : isTranscriptAudioUpload(req.method, req.url)
        ? raw(req, res, next)
        : next(),
  );

  app.use((req: express.Request, res: express.Response, next: express.NextFunction) =>
    isAuthRoute(req.url) || isTranscriptAudioUpload(req.method, req.url)
      ? next()
      : json(req, res, next),
  );
  app.use((req: express.Request, res: express.Response, next: express.NextFunction) =>
    isAuthRoute(req.url) || isTranscriptAudioUpload(req.method, req.url)
      ? next()
      : urlencoded(req, res, next),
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

  const app = await NestFactory.create(AppModule, new ExpressAdapter(server), {
    bodyParser: false,
    logger: ['error', 'warn', 'log'],
  });

  configureApp(app);
  await app.init();

  Logger.log('Nest application initialised', 'Bootstrap');
  return server;
}

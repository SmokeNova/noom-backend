import type { Server } from 'node:http';
import { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { AUTH_INSTANCE } from '../src/auth/auth.constants';
import { DRIZZLE, PG_POOL } from '../src/db/database.module';
import { STORAGE_PROVIDER } from '../src/storage/storage.constants';
import { fakeDatabase, queryResult } from './fake-db';
import { E2E_PROXY_SECRET } from './test-env';

/**
 * Boots the real `AppModule` — app-wide guard, pipe, interceptor and filter all
 * wired as they are in production — with only the two external dependencies
 * (Postgres, object storage) swapped for fakes. That keeps this runnable in CI
 * with no network while still exercising the composition, which is where
 * app-wide provider mistakes actually show up.
 *
 * Integration tests against a real Postgres (Testcontainers) arrive with the
 * storage governor in Phase 2 — see §21.
 */
const PROXY_SECRET = E2E_PROXY_SECRET;

const SESSION_USER = {
  id: 'user_1',
  email: 'maya@example.com',
  name: 'Maya Kern',
  image: null,
  emailVerified: false,
};

const PROFILE_ROW = {
  userId: 'user_1',
  displayName: 'Maya Kern',
  avatarUrl: null,
  role: 'Engineer',
  workspaceName: "Maya's workspace",
  defaultVisibility: 'private',
  onboardingCompletedAt: null,
  videoCount: 0,
  storageBytes: 0,
  createdAt: new Date('2026-08-02T00:00:00Z'),
};

describe('Noom API (e2e)', () => {
  let app: INestApplication;

  const db = fakeDatabase();
  const getSession = vi.fn().mockResolvedValue(null);

  /** Answers `GET /me`'s two reads: the profile row, then the storage ledger. */
  const seedMeReads = () => {
    db.select.mockReturnValueOnce(queryResult([PROFILE_ROW]));
    db.select.mockReturnValueOnce(queryResult([{ uploadsEnabled: true }]));
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PG_POOL)
      .useValue({ end: vi.fn() })
      .overrideProvider(DRIZZLE)
      .useValue({ ...db.db, execute: vi.fn().mockResolvedValue([]) })
      .overrideProvider(STORAGE_PROVIDER)
      .useValue({
        ping: vi.fn().mockResolvedValue(undefined),
        head: vi.fn().mockResolvedValue(null),
      })
      .overrideProvider(AUTH_INSTANCE)
      .useValue({
        api: { getSession },
        // Better Auth's own router, standing in for the real one: enough for the
        // controller's `toNodeHandler` to produce a response, so the tests below
        // exercise Nest's routing and guards rather than Better Auth's.
        handler: vi.fn(
          () =>
            new Response(JSON.stringify({ ok: true }), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            }),
        ),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  /** `getHttpServer()` is typed `any`; narrow it once here instead of at each call. */
  const server = (): Server => app.getHttpServer() as Server;

  const withProxy = (path: string) =>
    request(server()).get(path).set('x-proxy-secret', PROXY_SECRET);

  describe('GET /', () => {
    it('returns the service banner', async () => {
      const res = await withProxy('/').expect(200);
      expect(res.body).toMatchObject({ name: 'Noom API' });
    });

    it('sets a request id so a client error can be traced', async () => {
      const res = await withProxy('/').expect(200);
      expect(res.headers['x-request-id']).toBeTruthy();
    });

    it('echoes a caller-supplied request id rather than replacing it', async () => {
      const res = await request(server())
        .get('/')
        .set('x-proxy-secret', PROXY_SECRET)
        .set('x-request-id', 'caller-supplied-id')
        .expect(200);

      expect(res.headers['x-request-id']).toBe('caller-supplied-id');
    });
  });

  describe('GET /health', () => {
    it('reports both dependencies as ok', async () => {
      const res = await withProxy('/health').expect(200);
      expect(res.body).toMatchObject({
        status: 'ok',
        service: 'noom-api',
        checks: { database: { status: 'ok' }, storage: { status: 'ok' } },
      });
    });

    it('answers without the proxy secret, so uptime checks work', async () => {
      await request(server()).get('/health').expect(200);
    });
  });

  describe('GET /health/live', () => {
    it('reports the process as alive', async () => {
      const res = await request(server()).get('/health/live').expect(200);
      expect(res.body).toMatchObject({ status: 'alive', service: 'noom-api' });
    });

    /**
     * The keep-alive pinger is a third-party cron service holding no secret, and
     * Render polls this path too — both must work unauthenticated or the free
     * instance sleeps and the deploy is marked unhealthy (§2.3).
     */
    it('answers without the proxy secret', async () => {
      await request(server()).get('/health/live').expect(200);
    });
  });

  describe('security posture', () => {
    it('rejects a request that bypassed the proxy', async () => {
      const res = await request(server()).get('/').expect(403);
      expect(res.body.message).toMatch(/proxy/i);
    });

    it('rejects a wrong proxy secret', async () => {
      await request(server()).get('/').set('x-proxy-secret', 'wrong-secret-entirely').expect(403);
    });

    it('marks itself noindex — the API host is publicly resolvable', async () => {
      const res = await withProxy('/').expect(200);
      expect(res.headers['x-robots-tag']).toContain('noindex');
    });

    it('sends helmet security headers', async () => {
      const res = await withProxy('/').expect(200);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBeDefined();
    });

    it('does not advertise the framework', async () => {
      const res = await withProxy('/').expect(200);
      expect(res.headers['x-powered-by']).toBeUndefined();
    });

    it('does not set an Access-Control-Allow-Origin header', async () => {
      // CORS is off by design: a browser reaching this host means the proxy was
      // bypassed, and that should fail rather than be permitted (§2.4.4).
      const res = await withProxy('/').set('Origin', 'https://evil.example').expect(200);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('GET /me', () => {
    it('401s when there is no session', async () => {
      getSession.mockResolvedValueOnce(null);

      const res = await withProxy('/me').expect(401);
      expect(res.body).toMatchObject({ statusCode: 401, error: 'unauthorized' });
    });

    it('answers with the user, the onboarding state and the quota budget', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      seedMeReads();

      const res = await withProxy('/me').expect(200);

      expect(res.body).toMatchObject({
        user: { id: 'user_1', email: 'maya@example.com' },
        profile: { displayName: 'Maya Kern', defaultVisibility: 'private' },
        onboarding: { completed: false, completedAt: null },
        usage: { videoCount: 0, maxVideos: 10 },
        uploadsEnabled: true,
      });
    });

    /**
     * The session cookie is host-only on the *web* origin and reaches this
     * process only because the proxy forwards it, so `/me` must stay behind the
     * proxy guard like every other route (§2.4.4).
     */
    it('is not reachable around the proxy', async () => {
      await request(server()).get('/me').expect(403);
    });
  });

  describe('POST /me/onboarding', () => {
    it('rejects a body with unknown keys', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });

      const res = await request(server())
        .post('/me/onboarding')
        .set('x-proxy-secret', PROXY_SECRET)
        .send({ displayName: 'Maya Kern', admin: true })
        .expect(400);

      expect(res.body).toMatchObject({ statusCode: 400 });
    });

    /**
     * `restricted` means "only the addresses on this video's access list", so a
     * brand-new video defaulting to it would be one nobody can open.
     */
    it('rejects restricted as a default visibility', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });

      await request(server())
        .post('/me/onboarding')
        .set('x-proxy-secret', PROXY_SECRET)
        .send({ displayName: 'Maya Kern', defaultVisibility: 'restricted' })
        .expect(400);
    });

    it('401s when there is no session', async () => {
      getSession.mockResolvedValueOnce(null);

      await request(server())
        .post('/me/onboarding')
        .set('x-proxy-secret', PROXY_SECRET)
        .send({ displayName: 'Maya Kern' })
        .expect(401);
    });
  });

  /**
   * §14.2 puts auth writes at 10 per 10 minutes per IP. The limit lives on a
   * `@Post` handler declared above the `@All` catch-all, which is a routing
   * subtlety worth a test: swap the two and auth keeps working while the limit
   * silently stops applying.
   */
  describe('auth rate limiting', () => {
    const signIn = () =>
      request(server())
        .post('/auth/sign-in/email')
        .set('x-proxy-secret', PROXY_SECRET)
        .set('x-real-ip', '203.0.113.10')
        .send({ email: 'maya@example.com', password: 'a-long-enough-password' });

    it('limits writes to 10 per IP and then answers 429', async () => {
      for (let attempt = 0; attempt < 10; attempt++) {
        await signIn().expect(200);
      }

      const res = await signIn().expect(429);
      expect(res.body).toMatchObject({ error: 'rate_limited' });
      expect(res.headers['retry-after']).toBeDefined();
    });

    it('leaves reads unlimited — session lookups do no hashing', async () => {
      const res = await request(server())
        .get('/auth/get-session')
        .set('x-proxy-secret', PROXY_SECRET)
        .set('x-real-ip', '203.0.113.10')
        .expect(200);

      expect(res.headers['x-ratelimit-limit']).toBeUndefined();
    });
  });

  describe('error shape', () => {
    it('returns a machine-readable code on an unknown route', async () => {
      const res = await withProxy('/does-not-exist').expect(404);
      expect(res.body).toMatchObject({ statusCode: 404, error: 'not_found' });
      expect(res.body.requestId).toBeTruthy();
    });
  });
});

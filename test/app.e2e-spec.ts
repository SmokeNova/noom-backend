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

describe('Noom API (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PG_POOL)
      .useValue({ end: vi.fn() })
      .overrideProvider(DRIZZLE)
      .useValue({ execute: vi.fn().mockResolvedValue([]) })
      .overrideProvider(STORAGE_PROVIDER)
      .useValue({
        ping: vi.fn().mockResolvedValue(undefined),
        head: vi.fn().mockResolvedValue(null),
      })
      .overrideProvider(AUTH_INSTANCE)
      .useValue({ api: { getSession: vi.fn().mockResolvedValue(null) }, handler: vi.fn() })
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

  describe('error shape', () => {
    it('returns a machine-readable code on an unknown route', async () => {
      const res = await withProxy('/does-not-exist').expect(404);
      expect(res.body).toMatchObject({ statusCode: 404, error: 'not_found' });
      expect(res.body.requestId).toBeTruthy();
    });
  });
});

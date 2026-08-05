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
import { videoRow } from './fixtures';
import { E2E_PROXY_SECRET } from './test-env';

/**
 * Boots the real `AppModule` — app-wide guard, pipe, interceptor and filter all
 * wired as they are in production — with only the two external dependencies
 * (Postgres, object storage) swapped for fakes. That keeps this runnable in CI
 * with no network while still exercising the composition, which is where
 * app-wide provider mistakes actually show up.
 *
 * What needs a real database — the storage governor's admission race — lives in
 * `src/governor/storage-governor.integration.spec.ts`, which runs against
 * `TEST_DATABASE_URL` and skips without it.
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
  transcriptsEnabled: true,
  onboardingCompletedAt: null,
  videoCount: 0,
  storageBytes: 0,
  createdAt: new Date('2026-08-02T00:00:00Z'),
};

describe('Noom API (e2e)', () => {
  let app: INestApplication;

  const db = fakeDatabase();
  const getSession = vi.fn().mockResolvedValue(null);

  /**
   * One object, referenced by both the provider and its own `transaction` — see
   * the note at `overrideProvider(DRIZZLE)` for why it is not a spread.
   */
  const fakeDrizzle: Record<string, unknown> = {
    ...db.db,
    execute: vi.fn().mockResolvedValue([]),
  };
  fakeDrizzle.transaction = (fn: (tx: unknown) => unknown) => fn(fakeDrizzle);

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
      /**
       * `transaction` runs its callback against **this same object**, not a
       * fresh spread of `db.db`. A copy would be missing every override defined
       * here — `execute` today, whatever gets added tomorrow — so the same call
       * would work outside a transaction and throw inside one, which is exactly
       * the difference these tests are least equipped to notice.
       *
       * Nothing is actually opened: what these tests exercise is which requests
       * are refused and with what code, and the transactional behaviour that
       * genuinely matters is covered against a real Postgres in
       * `storage-governor.integration.spec.ts`.
       */
      .useValue(fakeDrizzle)
      .overrideProvider(STORAGE_PROVIDER)
      .useValue({
        ping: vi.fn().mockResolvedValue(undefined),
        head: vi.fn().mockResolvedValue(null),
        signGetUrl: vi.fn((key: string) => Promise.resolve(`https://signed/${key}`)),
        signDownloadUrl: vi.fn((key: string) => Promise.resolve(`https://signed/${key}?dl=1`)),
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

    /**
     * `bodyParser: false` because `configureApp` installs them — the same three
     * the deployed process gets, including the raw-audio exception. Leaving
     * Nest's defaults on would put a second JSON parser in front of them and
     * this suite would be testing a stack that ships nowhere.
     */
    app = moduleFixture.createNestApplication({ bodyParser: false });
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

  /**
   * Phase 2's routes, exercised through the real guard/pipe/filter stack. The
   * database is a fake, so what these assert is the composition — who is
   * refused, what a bad body does, and which status code a client branches on.
   * The behaviour that needs a real database is in
   * `governor/storage-governor.integration.spec.ts`.
   */
  describe('videos and upload', () => {
    const post = (path: string) => request(server()).post(path).set('x-proxy-secret', PROXY_SECRET);

    const VIDEO_ID = '7a3f2c8e-0000-4000-8000-000000000001';
    const validDraft = {
      title: 'Sprint demo',
      durationMs: 42_000,
      sizeBytes: 12 * 1024 * 1024,
      mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      width: 1920,
      height: 1080,
      recordingMode: 'screen',
    };

    it('401s an unauthenticated library read', async () => {
      getSession.mockResolvedValueOnce(null);
      await withProxy('/videos').expect(401);
    });

    it('is not reachable around the proxy', async () => {
      await request(server()).get('/videos').expect(403);
    });

    it('rejects a draft declaring more than the per-video byte cap', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });

      const res = await post('/videos')
        .send({ ...validDraft, sizeBytes: 200 * 1024 * 1024 })
        .expect(400);

      expect(res.body).toMatchObject({ statusCode: 400 });
    });

    it('rejects a draft longer than the five-minute cap', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      await post('/videos')
        .send({ ...validDraft, durationMs: 301_000 })
        .expect(400);
    });

    /**
     * `mimeType` becomes an object key's extension and comes back as a
     * `Content-Type` on playback, so it is allow-listed rather than parsed.
     */
    it('rejects a container it does not serve', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      // No `db.select` is queued: the container is checked before the quota
      // transaction is opened, which is the cheap-rejection ordering §5.4 wants.
      const res = await post('/videos')
        .send({ ...validDraft, mimeType: 'text/html' })
        .expect(415);

      expect(res.body).toMatchObject({ error: 'unsupported_container' });
    });

    it('rejects unknown keys on a draft', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      await post('/videos')
        .send({ ...validDraft, status: 'ready' })
        .expect(400);
    });

    it('rejects a non-uuid video id rather than reaching the database', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      await post('/videos/not-a-uuid/upload/init').expect(400);
    });

    it('404s an upload against a video that is not yours', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      db.select.mockReturnValueOnce(queryResult([])); // requireOwned finds nothing

      const res = await post(`/videos/${VIDEO_ID}/upload/init`).expect(404);
      // 404 rather than 403 on purpose: a 403 would confirm the id exists.
      expect(res.body).toMatchObject({ error: 'video_not_found' });
    });

    it('rejects an empty part-urls request', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      await post(`/videos/${VIDEO_ID}/upload/part-urls`).send({ partNumbers: [] }).expect(400);
    });

    it('rejects repeated part numbers before any URL is minted', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      await post(`/videos/${VIDEO_ID}/upload/part-urls`)
        .send({ partNumbers: [1, 1] })
        .expect(400);
    });
  });

  /**
   * `/system/storage` is the manual kill switch. `ADMIN_USER_IDS` is unset in
   * the test environment, which is also the shipped default — so the assertion
   * here is that the default is "nobody", not "everybody".
   */
  describe('GET /system/storage', () => {
    it('403s a signed-in user who is not an operator', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });

      const res = await withProxy('/system/storage').expect(403);
      expect(res.body).toMatchObject({ error: 'admin_only' });
    });

    it('401s before it even considers the operator list', async () => {
      getSession.mockResolvedValueOnce(null);
      await withProxy('/system/storage').expect(401);
    });
  });

  /**
   * Phases 3–5: the viewer-facing surface, through the real guard stack.
   *
   * The decisions themselves live in `sharing/access-result.spec.ts`; what these
   * pin is that the guard is actually *on* these routes and that each denial
   * arrives as the status code the web app branches on.
   */
  describe('watch, sharing, comments and views', () => {
    const SLUG = 'slug0000000000000000aa';
    const VIDEO_ID = '7a3f2c8e-0000-4000-8000-000000000001';

    const get = (path: string) => request(server()).get(path).set('x-proxy-secret', PROXY_SECRET);
    const post = (path: string) => request(server()).post(path).set('x-proxy-secret', PROXY_SECRET);

    /** Enough of a `videos` row for the guard and the watch response. */
    const readyVideo = (over: Record<string, unknown> = {}) => ({
      id: VIDEO_ID,
      slug: SLUG,
      ownerId: 'user_1',
      folderId: null,
      title: 'Sprint demo',
      description: null,
      status: 'ready',
      visibility: 'link',
      passwordHash: null,
      passwordVersion: 0,
      allowComments: true,
      allowDownload: false,
      expiresAt: null,
      storageKey: `videos/${VIDEO_ID}/source.mp4`,
      thumbnailKey: null,
      uploadId: null,
      mimeType: 'video/mp4',
      sizeBytes: 1024,
      durationMs: 42_000,
      width: 1920,
      height: 1080,
      recordingMode: 'screen',
      hasAudio: true,
      transcriptStatus: 'none',
      summary: null,
      aiTitleSuggested: null,
      viewCount: 0,
      uniqueViewCount: 0,
      commentCount: 0,
      createdAt: new Date('2026-08-04T00:00:00Z'),
      updatedAt: new Date('2026-08-04T00:00:00Z'),
      deletedAt: null,
      ...over,
    });

    it('serves a link video to an anonymous visitor', async () => {
      getSession.mockResolvedValueOnce(null);
      db.select.mockReturnValueOnce(queryResult([readyVideo()])); // the guard's lookup
      db.select.mockReturnValueOnce(queryResult([{ name: 'Maya Kern', displayName: null }]));

      const res = await get(`/watch/${SLUG}`).expect(200);

      expect(res.body).toMatchObject({
        slug: SLUG,
        owner: { name: 'Maya Kern', initials: 'MK' },
        role: 'viewer',
        // Anonymous: may watch, may not post.
        canComment: false,
      });
      expect(res.body.playbackUrl).toContain(`videos/${VIDEO_ID}/source.mp4`);
    });

    it('never sends the owner-only fields to a viewer', async () => {
      getSession.mockResolvedValueOnce(null);
      db.select.mockReturnValueOnce(queryResult([readyVideo()]));
      db.select.mockReturnValueOnce(queryResult([{ name: 'Maya Kern', displayName: null }]));

      const res = await get(`/watch/${SLUG}`).expect(200);

      expect(res.body).not.toHaveProperty('sizeBytes');
      expect(res.body).not.toHaveProperty('hasPassword');
      expect(res.body).not.toHaveProperty('expiresAt');
      expect(res.body).not.toHaveProperty('uniqueViewCount');
    });

    it('404s an unknown slug', async () => {
      getSession.mockResolvedValueOnce(null);
      db.select.mockReturnValueOnce(queryResult([]));

      const res = await get('/watch/nosuchslug000000000aa').expect(404);
      expect(res.body).toMatchObject({ error: 'video_not_found' });
    });

    it('asks an anonymous visitor to sign in for a restricted video', async () => {
      getSession.mockResolvedValueOnce(null);
      db.select.mockReturnValueOnce(queryResult([readyVideo({ visibility: 'restricted' })]));

      const res = await get(`/watch/${SLUG}`).expect(401);
      expect(res.body).toMatchObject({ error: 'auth_required' });
    });

    it('demands the password on a protected video, with a code the page branches on', async () => {
      getSession.mockResolvedValueOnce(null);
      db.select.mockReturnValueOnce(queryResult([readyVideo({ passwordHash: '$argon2id$x' })]));

      const res = await get(`/watch/${SLUG}`).expect(403);
      expect(res.body).toMatchObject({ error: 'password_required' });
    });

    it('answers 410 for an expired link', async () => {
      getSession.mockResolvedValueOnce(null);
      db.select.mockReturnValueOnce(
        queryResult([readyVideo({ expiresAt: new Date('2020-01-01T00:00:00Z') })]),
      );

      await get(`/watch/${SLUG}`).expect(410);
    });

    it('is not reachable around the proxy, like everything else', async () => {
      await request(server()).get(`/watch/${SLUG}`).expect(403);
    });

    /**
     * The tightest limit in the project (§14.2), and the only endpoint where
     * guessing a secret costs an attacker nothing but a request.
     */
    it('limits password attempts to five per IP and video', async () => {
      const attempt = () =>
        post(`/watch/${SLUG}/password`)
          .set('x-real-ip', '203.0.113.55')
          .send({ password: 'wrong-guess' });

      for (let i = 0; i < 5; i++) {
        db.select.mockReturnValueOnce(queryResult([readyVideo({ passwordHash: '$argon2id$x' })]));
        await attempt().expect(401);
      }

      const res = await attempt().expect(429);
      expect(res.body).toMatchObject({ error: 'rate_limited' });
    });

    it('404s a password submitted to a video that has none', async () => {
      // Same answer as an unknown slug: a caller who cannot watch it should not
      // learn whether it exists or whether it is locked.
      db.select.mockReturnValueOnce(queryResult([readyVideo()]));

      await post(`/watch/${SLUG}/password`)
        .set('x-real-ip', '203.0.113.56')
        .send({ password: 'anything' })
        .expect(404);
    });

    it('refuses an anonymous comment', async () => {
      getSession.mockResolvedValueOnce(null);
      await post(`/watch/${SLUG}/comments`).send({ body: 'hello' }).expect(401);
    });

    it('rejects a comment over the length cap', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      db.select.mockReturnValueOnce(queryResult([readyVideo()]));

      await post(`/watch/${SLUG}/comments`)
        .send({ body: 'x'.repeat(2001) })
        .expect(400);
    });

    it('rejects an unknown key on a comment', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      db.select.mockReturnValueOnce(queryResult([readyVideo()]));

      await post(`/watch/${SLUG}/comments`).send({ body: 'hello', authorId: 'user_9' }).expect(400);
    });

    it('opens a view session for an anonymous viewer and sets the anon cookie', async () => {
      getSession.mockResolvedValueOnce(null);
      db.select.mockReturnValueOnce(queryResult([readyVideo()])); // guard
      db.select.mockReturnValueOnce(queryResult([])); // nothing in 24 h
      db.select.mockReturnValueOnce(queryResult([])); // never watched
      db.insert.mockReturnValueOnce(queryResult([{ id: 'a1111111-2222-4333-8444-555555555555' }]));

      const res = await post(`/watch/${SLUG}/views`).expect(201);

      expect(res.body.viewSessionId).toBeTruthy();
      expect([res.headers['set-cookie']].flat().join(';')).toContain('noom_anon=');
    });

    it('does not count the owner watching their own video', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      db.select.mockReturnValueOnce(queryResult([readyVideo()]));

      const res = await post(`/watch/${SLUG}/views`).expect(201);
      expect(res.body).toEqual({ viewSessionId: null });
    });

    it('401s analytics for anyone not signed in', async () => {
      getSession.mockResolvedValueOnce(null);
      await get(`/videos/${VIDEO_ID}/analytics`).expect(401);
    });

    it('rejects a PATCH password under the minimum length', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });

      await request(server())
        .patch(`/videos/${VIDEO_ID}`)
        .set('x-proxy-secret', PROXY_SECRET)
        .send({ password: 'short' })
        .expect(400);
    });

    it('rejects a PATCH trying to set a column the governor owns', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });

      await request(server())
        .patch(`/videos/${VIDEO_ID}`)
        .set('x-proxy-secret', PROXY_SECRET)
        .send({ status: 'ready' })
        .expect(400);
    });

    it('404s an invite claim for a video that is not there', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      db.select.mockReturnValueOnce(queryResult([]));

      await post(`/watch/${SLUG}/invite`).send({ token: 'invite0000000000000abc' }).expect(404);
    });
  });

  /**
   * Phase 6 and 7's routes, again through the real stack. What is worth
   * asserting here rather than in a service spec is everything that is a
   * property of the *composition*: which guard runs first, that a route exists
   * at the path the web app calls, and — the one that has no other home — that
   * `bootstrap.ts` hands the transcript upload a raw-body parser while every
   * other route still gets JSON.
   */
  describe('folders and transcripts', () => {
    const get = (path: string) => request(server()).get(path).set('x-proxy-secret', PROXY_SECRET);
    const post = (path: string) => request(server()).post(path).set('x-proxy-secret', PROXY_SECRET);

    const VIDEO_ID = '7a3f2c8e-0000-4000-8000-000000000001';
    const FOLDER_ID = '11111111-0000-4000-8000-000000000001';

    it('401s the folder tree without a session', async () => {
      getSession.mockResolvedValueOnce(null);
      await get('/folders').expect(401);
    });

    it('is not reachable around the proxy', async () => {
      await request(server()).get('/folders').expect(403);
    });

    it('rejects a folder name that is only whitespace', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      await post('/folders').send({ name: '   ' }).expect(400);
    });

    it('rejects unknown keys on a folder', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      await post('/folders').send({ name: 'Work', colour: 'blue' }).expect(400);
    });

    it('rejects a delete strategy that is not one of the two', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      await request(server())
        .delete(`/folders/${FOLDER_ID}?strategy=burn-it-all`)
        .set('x-proxy-secret', PROXY_SECRET)
        .expect(400);
    });

    it('rejects a sort the library does not offer', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      await get('/videos?sort=random').expect(400);
    });

    it('rejects a folderId that is neither a uuid nor "root"', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      await get('/videos?folderId=somewhere').expect(400);
    });

    /**
     * The raw-body wiring, seen from outside. A JSON body on this path proves
     * the audio parser did *not* consume it and the route still refused —
     * without which the only signal would be an empty `Buffer` deep in a
     * service.
     */
    it('refuses a JSON body on the audio route', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      // No row is queued on purpose: the controller refuses this before any
      // database read, and a queued one would leak into the next test.

      const res = await post(`/videos/${VIDEO_ID}/transcript`)
        .send({ text: 'here is a transcript I made earlier' })
        .expect(400);

      expect(res.body).toMatchObject({ error: 'audio_expected' });
    });

    /**
     * The other half of the same wiring: an `audio/*` body reaches the handler
     * as bytes rather than as `{}`, so the request gets past the controller and
     * is refused by the service instead.
     *
     * The refusal it lands on is `ai_disabled`, because `test-env.ts` deletes
     * `GENAI_API_KEY`. That is the assertion doing double duty: it proves the
     * parser ran, and it proves a deployment with no provider answers 503 rather
     * than 500 — the configuration a fresh clone and CI both have.
     */
    it('accepts an audio body and reaches the service’s own refusals', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      db.select.mockReturnValueOnce(queryResult([videoRow()]));

      const res = await post(`/videos/${VIDEO_ID}/transcript`)
        .set('content-type', 'audio/ogg')
        .send(Buffer.from('OggS-not-really'))
        .expect(503);

      expect(res.body).toMatchObject({ error: 'ai_disabled' });
    });

    it('reports AI as unavailable on /me when no provider is configured', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      seedMeReads();

      const res = await get('/me').expect(200);
      expect(res.body).toMatchObject({
        aiEnabled: false,
        profile: { transcriptsEnabled: true },
      });
    });

    it('401s the transcript read without a session', async () => {
      getSession.mockResolvedValueOnce(null);
      await get(`/videos/${VIDEO_ID}/transcript`).expect(401);
    });

    it('rejects a non-uuid video id rather than reaching the database', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      await get('/videos/not-a-uuid/transcript').expect(400);
    });

    it('rejects an ai-metadata body that is not a decision', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      await post(`/videos/${VIDEO_ID}/ai-metadata`).send({ title: 'mine now' }).expect(400);
    });

    /**
     * A transcript is the recording's contents in another form, so the viewer's
     * read wears the same `VideoAccessGuard` as the video — otherwise it would
     * be a way to read a password-protected video without the password.
     */
    it('404s a transcript for a slug nobody may see', async () => {
      getSession.mockResolvedValueOnce(null);
      db.select.mockReturnValueOnce(queryResult([]));

      await get('/watch/slug0000000000000000aa/transcript').expect(404);
    });

    it('rejects unknown keys on a preferences write', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      await request(server())
        .patch('/me/preferences')
        .set('x-proxy-secret', PROXY_SECRET)
        .send({ transcriptsEnabled: true, plan: 'enterprise' })
        .expect(400);
    });

    it('rejects an empty preferences write rather than doing nothing quietly', async () => {
      getSession.mockResolvedValueOnce({ user: SESSION_USER });
      await request(server())
        .patch('/me/preferences')
        .set('x-proxy-secret', PROXY_SECRET)
        .send({})
        .expect(400);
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

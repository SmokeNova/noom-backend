import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { Pool } from 'pg';
import request, { type Response } from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { hashPassword } from '../src/auth/password';
import { configureApp } from '../src/bootstrap';
import { PG_POOL } from '../src/db/database.module';
import { E2E_ADMIN_SECRET, E2E_PROXY_SECRET } from './test-env';

// Run only against a disposable database with all Drizzle migrations applied.
const databaseUrl = process.env.SUPPORT_TEST_DATABASE_URL;
const origin = process.env.PUBLIC_ORIGIN ?? 'http://localhost:3000';

function cookies(response: Response) {
  const headers: unknown = response.headers['set-cookie'];
  return (Array.isArray(headers) ? (headers as string[]) : []).map(
    (cookie) => cookie.split(';')[0],
  );
}

describe.runIf(Boolean(databaseUrl))('Support sign-in (Better Auth and Postgres)', () => {
  const target = `support_test_${randomUUID()}`;
  const actor = 'photon_fox_owner';
  const email = `${target}@example.test`;
  const password = 'local-support-integration-test';
  const body = JSON.stringify({ actorId: actor });
  const issuePath = `/admin/v1/users/${target}/impersonate`;
  let pool: Pool;
  let app: INestApplication;

  beforeAll(async () => {
    pool = new Pool({ connectionString: databaseUrl });
    await pool.query(
      'INSERT INTO "user" (id, name, email, email_verified) VALUES ($1, $2, $3, true)',
      [target, 'Support Test Customer', email],
    );
    await pool.query(
      'INSERT INTO "account" (id, account_id, provider_id, user_id, password) VALUES ($1, $1, $2, $1, $3)',
      [target, 'credential', await hashPassword(password)],
    );
    await pool.query('INSERT INTO user_profile (user_id) VALUES ($1)', [target]);
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PG_POOL)
      .useValue(pool)
      .compile();
    app = configureApp(module.createNestApplication({ bodyParser: false }));
    await app.init();
  }, 30_000);

  afterAll(async () => {
    if (!pool) return;
    try {
      await pool.query('DELETE FROM support_grant WHERE user_id = $1', [target]);
      await pool.query('DELETE FROM "user" WHERE id = $1', [target]);
    } finally {
      if (app) await app.close();
      else await pool.end();
    }
  });

  const server = () => app.getHttpServer() as Server;
  const post = (path: string) =>
    request(server()).post(path).set('x-proxy-secret', E2E_PROXY_SECRET);
  const get = (path: string) => request(server()).get(path).set('x-proxy-secret', E2E_PROXY_SECRET);
  const redeem = (code: string) =>
    post('/auth/support/redeem').set('origin', origin).send({ code });
  const signedIssue = (nonce = randomBytes(16).toString('hex')) => {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const digest = createHash('sha256').update(body).digest('hex');
    const signature = createHmac('sha256', Buffer.from(E2E_ADMIN_SECRET, 'hex'))
      .update(`POST\n/api${issuePath}\n${timestamp}\n${nonce}\n${digest}`)
      .digest('hex');
    return post(issuePath)
      .set('x-admin-timestamp', timestamp)
      .set('x-admin-nonce', nonce)
      .set('x-admin-signature', signature)
      .type('json');
  };

  it('requires the service signature and rejects a reused nonce', async () => {
    await post(issuePath).type('json').send(body).expect(403);
    const nonce = randomBytes(16).toString('hex');
    await signedIssue(nonce).send(body.replace(actor, 'tampered')).expect(403);
    await signedIssue(nonce).send(body).expect(201);
    await signedIssue(nonce).send(body).expect(409);
  });

  it('preserves an existing login, rejects a foreign origin, and consumes a code exactly once', async () => {
    const normal = await post('/auth/sign-in/email')
      .set('origin', origin)
      .send({ email, password })
      .expect(200);
    const normalCookies = cookies(normal);
    expect(normalCookies.length).toBeGreaterThan(0);
    const {
      body: { code },
    } = (await signedIssue().send(body).expect(201)) as { body: { code: string } };
    await post('/auth/support/redeem')
      .set('origin', 'https://other.example.test')
      .send({ code })
      .expect(403);
    const conflict = await redeem(code).set('cookie', normalCookies.join('; ')).expect(409);
    expect(cookies(conflict)).toEqual([]);
    const attempts = await Promise.all([redeem(code), redeem(code)]);
    expect(attempts.map(({ status }) => status).sort()).toEqual([200, 401]);
    expect(attempts.find(({ status }) => status === 200)?.body).toEqual({ success: true });
    await post('/auth/support/exit')
      .set('origin', origin)
      .set('cookie', normalCookies.join('; '))
      .expect(403);
    await get('/me').set('cookie', normalCookies.join('; ')).expect(200);
  });

  it('enforces expiry and read-only access and revokes the session on exit', async () => {
    const { body: grant } = (await signedIssue().send(body).expect(201)) as {
      body: { code: string; grantId: string };
    };
    const started = await redeem(grant.code).expect(200);
    const [sessionCookie] = cookies(started);
    expect(sessionCookie).toContain('better-auth.session_token=');
    // Deliberately omit the "don't remember" cookie. The database session
    // itself must remain short even if a client drops that cookie.
    const me = await get('/me').set('cookie', sessionCookie).expect(200);
    expect(me.body).toMatchObject({
      user: { id: target },
      supportSession: { expiresAt: expect.any(String) },
    });
    await expect(
      pool.query(
        "UPDATE session SET expires_at = now() + interval '30 minutes' WHERE support_grant_id = $1",
        [grant.grantId],
      ),
    ).rejects.toMatchObject({ code: '23514' });
    await get('/videos').set('cookie', sessionCookie).expect(200);
    await get('/auth/get-session').set('cookie', sessionCookie).expect(403);
    await post('/videos').set('cookie', sessionCookie).send({}).expect(403);
    await post('/watch/example/views').set('cookie', sessionCookie).expect(403);
    await get('/watch/example/download').set('cookie', sessionCookie).expect(403);
    await post('/auth/update-user')
      .set('cookie', sessionCookie)
      .set('origin', origin)
      .send({ name: 'Changed' })
      .expect(403);
    await post('/auth/support/exit').set('cookie', sessionCookie).set('origin', origin).expect(200);
    await get('/me').set('cookie', sessionCookie).expect(401);
    const {
      rows: [audit],
    } = await pool.query('SELECT started_at, exited_at FROM support_grant WHERE id = $1', [
      grant.grantId,
    ]);
    expect(audit).toMatchObject({ started_at: expect.any(Date), exited_at: expect.any(Date) });

    const { body: expired } = (await signedIssue().send(body).expect(201)) as {
      body: { code: string; grantId: string };
    };
    await pool.query(
      "UPDATE support_grant SET expires_at = now() - interval '1 second' WHERE id = $1",
      [expired.grantId],
    );
    await redeem(expired.code).expect(401);

    const { body: expiring } = (await signedIssue().send(body).expect(201)) as {
      body: { code: string; grantId: string };
    };
    const expiringSession = await redeem(expiring.code).expect(200);
    await pool.query(
      "UPDATE session SET expires_at = now() - interval '1 second' WHERE support_grant_id = $1",
      [expiring.grantId],
    );
    await get('/me').set('cookie', cookies(expiringSession).join('; ')).expect(401);
  });
});

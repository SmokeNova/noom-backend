import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.schema';

/**
 * A minimal env that passes in development. Individual tests spread over it, so
 * each one states only the variable it is about.
 */
const base = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/noom',
  BETTER_AUTH_SECRET: 'a'.repeat(32),
  PUBLIC_ORIGIN: 'http://localhost:3000',
  RESEND_API_KEY: 're_test',
  S3_ENDPOINT: 'https://s3.us-west-004.backblazeb2.com',
  S3_ACCESS_KEY_ID: 'key-id',
  S3_SECRET_ACCESS_KEY: 'key-secret',
};

const prodExtras = {
  NODE_ENV: 'production',
  PUBLIC_ORIGIN: 'https://noom-web.vercel.app',
  PROXY_SHARED_SECRET: 'p'.repeat(16),
  IP_HASH_SALT: 's'.repeat(16),
  UPSTASH_REDIS_REST_URL: 'https://example.upstash.io',
  UPSTASH_REDIS_REST_TOKEN: 'read-only-token',
};

describe('validateEnv', () => {
  it('applies documented defaults', () => {
    const env = validateEnv({ ...base });

    expect(env.NODE_ENV).toBe('development');
    // 4000, so it never collides with the Next.js web app on 3000.
    expect(env.PORT).toBe(4000);
    expect(env.STORAGE_PROVIDER).toBe('b2');
    expect(env.S3_BUCKET).toBe('noom-media');
    expect(env.S3_FORCE_PATH_STYLE).toBe(false);
    expect(env.RETENTION_DAYS).toBe(30);
    expect(env.AUTH_EMAIL_FROM).toBe('no-reply@noom.maazimran.dev');
    expect(env.MAINTENANCE_REDIS_KEY).toBe('noom:maintenance');
    expect(env.MAINTENANCE_POLL_INTERVAL_MS).toBe(10_000);
  });

  it('defaults the storage budget to 8 GiB, below the 10 GB free tier', () => {
    expect(validateEnv({ ...base }).GLOBAL_STORAGE_BUDGET_BYTES).toBe(8 * 1024 ** 3);
    expect(validateEnv({ ...base }).STORAGE_WARN_RATIO).toBe(0.8);
    expect(validateEnv({ ...base }).STORAGE_TRIP_RATIO).toBe(1);
  });

  it('coerces numeric and boolean strings from the environment', () => {
    const env = validateEnv({
      ...base,
      PORT: '5123',
      RETENTION_DAYS: '7',
      STORAGE_WARN_RATIO: '0.5',
      S3_FORCE_PATH_STYLE: 'true',
    });

    expect(env.PORT).toBe(5123);
    expect(env.RETENTION_DAYS).toBe(7);
    expect(env.STORAGE_WARN_RATIO).toBe(0.5);
    expect(env.S3_FORCE_PATH_STYLE).toBe(true);
  });

  /**
   * The alternative — treating anything unrecognised as `false` — would make a
   * typo mean the opposite of what was written, silently. "Validated at boot"
   * has to cover misspellings or it only covers the variables nobody gets wrong.
   */
  it('rejects a misspelled boolean rather than reading it as false', () => {
    expect(() => validateEnv({ ...base, S3_FORCE_PATH_STYLE: 'treu' })).toThrow(
      /S3_FORCE_PATH_STYLE/,
    );

    for (const falsy of ['0', 'false', 'no', 'off', '']) {
      expect(validateEnv({ ...base, S3_FORCE_PATH_STYLE: falsy }).S3_FORCE_PATH_STYLE).toBe(false);
    }
    for (const truthy of ['1', 'TRUE', ' yes ', 'on']) {
      expect(validateEnv({ ...base, S3_FORCE_PATH_STYLE: truthy }).S3_FORCE_PATH_STYLE).toBe(true);
    }
  });

  it.each(['DATABASE_URL', 'BETTER_AUTH_SECRET', 'PUBLIC_ORIGIN', 'S3_ENDPOINT'])(
    'rejects a missing %s even in development',
    (key) => {
      const partial = { ...base } as Record<string, unknown>;
      delete partial[key];
      expect(() => validateEnv(partial)).toThrow(new RegExp(key));
    },
  );

  it('rejects a BETTER_AUTH_SECRET under 32 characters', () => {
    expect(() => validateEnv({ ...base, BETTER_AUTH_SECRET: 'short' })).toThrow(
      /BETTER_AUTH_SECRET/,
    );
  });

  it('rejects a DATABASE_URL that is not a postgres URL', () => {
    expect(() => validateEnv({ ...base, DATABASE_URL: 'mysql://localhost/noom' })).toThrow(
      /DATABASE_URL/,
    );
  });

  describe('production-only requirements', () => {
    it('accepts a fully configured production env', () => {
      const env = validateEnv({ ...base, ...prodExtras });
      expect(env.NODE_ENV).toBe('production');
      expect(env.PROXY_SHARED_SECRET).toBe('p'.repeat(16));
    });

    it.each([
      'PROXY_SHARED_SECRET',
      'IP_HASH_SALT',
      'UPSTASH_REDIS_REST_URL',
      'UPSTASH_REDIS_REST_TOKEN',
    ])('requires %s in production', (key) => {
      const partial = { ...base, ...prodExtras } as Record<string, unknown>;
      delete partial[key];
      expect(() => validateEnv(partial)).toThrow(new RegExp(key));
    });

    /**
     * Scheduled jobs run in-process on Render (§15.3), so there is no endpoint
     * for a secret to guard. Requiring it would force a meaningless value into
     * the deployment, and a meaningless required secret is one people copy from
     * a tutorial.
     */
    it('does not require CRON_SECRET, since no job is triggered over HTTP', () => {
      const env = validateEnv({ ...base, ...prodExtras });
      expect(env.CRON_SECRET).toBeUndefined();
    });

    it('allows those same secrets to be absent in development', () => {
      expect(() => validateEnv({ ...base })).not.toThrow();
    });
  });

  it('requires a Resend API key in every environment', () => {
    const partial = { ...base } as Record<string, unknown>;
    delete partial.RESEND_API_KEY;
    expect(() => validateEnv(partial)).toThrow(/RESEND_API_KEY/);
  });

  describe('cross-field invariants', () => {
    it('rejects a warn ratio above the trip ratio', () => {
      expect(() =>
        validateEnv({ ...base, STORAGE_WARN_RATIO: '0.9', STORAGE_TRIP_RATIO: '0.5' }),
      ).toThrow(/STORAGE_WARN_RATIO must be <= STORAGE_TRIP_RATIO/);
    });

    it('accepts equal warn and trip ratios', () => {
      expect(() =>
        validateEnv({ ...base, STORAGE_WARN_RATIO: '1', STORAGE_TRIP_RATIO: '1' }),
      ).not.toThrow();
    });

    it('requires the Upstash URL and token as a pair', () => {
      expect(() =>
        validateEnv({ ...base, UPSTASH_REDIS_REST_URL: 'https://example.upstash.io' }),
      ).toThrow(/must be set together/);
      expect(() => validateEnv({ ...base, UPSTASH_REDIS_REST_TOKEN: 'token' })).toThrow(
        /must be set together/,
      );
    });

    it('requires an HTTPS Upstash REST endpoint', () => {
      expect(() =>
        validateEnv({
          ...base,
          UPSTASH_REDIS_REST_URL: 'http://example.upstash.io',
          UPSTASH_REDIS_REST_TOKEN: 'token',
        }),
      ).toThrow(/UPSTASH_REDIS_REST_URL/);
    });
  });

  describe('AI gateway settings', () => {
    const url = 'https://ai-gateway.example.com';
    const key = 'sk-cp-test-key-0123456789';

    it('are optional', () => {
      const env = validateEnv({ ...base });
      expect(env.AI_GATEWAY_URL).toBeUndefined();
      expect(env.AI_GATEWAY_API_KEY).toBeUndefined();
    });

    it('are accepted together, trimmed of pasted whitespace', () => {
      const env = validateEnv({
        ...base,
        AI_GATEWAY_URL: ` ${url} `,
        AI_GATEWAY_API_KEY: `${key}\n`,
      });
      expect(env.AI_GATEWAY_URL).toBe(url);
      expect(env.AI_GATEWAY_API_KEY).toBe(key);
    });

    it.each([
      { AI_GATEWAY_URL: url },
      { AI_GATEWAY_API_KEY: key },
      { AI_GATEWAY_URL: url, AI_GATEWAY_API_KEY: '' },
    ])('fail at boot when only one is set (%o)', (partial) => {
      expect(() => validateEnv({ ...base, ...partial })).toThrow(
        /AI_GATEWAY_URL and AI_GATEWAY_API_KEY must be set together/,
      );
    });

    it('count as unset when left blank', () => {
      expect(() =>
        validateEnv({ ...base, AI_GATEWAY_URL: '', AI_GATEWAY_API_KEY: '' }),
      ).not.toThrow();
    });

    it('will not send the key over plain http, except to this machine', () => {
      const withUrl = (value: string) =>
        validateEnv({ ...base, AI_GATEWAY_URL: value, AI_GATEWAY_API_KEY: key });

      expect(() => withUrl('http://ai-gateway.example.com')).toThrow(/AI_GATEWAY_URL/);
      expect(() => withUrl('http://localhost.example.com')).toThrow(/AI_GATEWAY_URL/);
      expect(() => withUrl('not a url')).toThrow(/AI_GATEWAY_URL/);
      expect(() => withUrl('http://localhost:3001')).not.toThrow();
      expect(() => withUrl('http://127.0.0.1:3001')).not.toThrow();
    });
  });

  /**
   * The OAuth pivot: these used to be required in production. Leaving them in
   * a deployment's env should now be inert, not a boot failure.
   */
  describe('after the move to email + password', () => {
    it('no longer requires OAuth client credentials in production', () => {
      expect(() => validateEnv({ ...base, ...prodExtras })).not.toThrow();
    });

    it('ignores leftover OAuth variables instead of rejecting them', () => {
      const env = validateEnv({
        ...base,
        GOOGLE_CLIENT_ID: 'stale-id',
        GOOGLE_CLIENT_SECRET: 'stale-secret',
      }) as Record<string, unknown>;

      expect(env.GOOGLE_CLIENT_ID).toBeUndefined();
    });
  });
});

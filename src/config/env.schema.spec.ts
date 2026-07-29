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
  S3_ENDPOINT: 'https://s3.us-west-004.backblazeb2.com',
  S3_ACCESS_KEY_ID: 'key-id',
  S3_SECRET_ACCESS_KEY: 'key-secret',
};

const prodExtras = {
  NODE_ENV: 'production',
  PUBLIC_ORIGIN: 'https://noom-web.vercel.app',
  GOOGLE_CLIENT_ID: 'google-id',
  GOOGLE_CLIENT_SECRET: 'google-secret',
  PROXY_SHARED_SECRET: 'p'.repeat(16),
  CRON_SECRET: 'c'.repeat(16),
  IP_HASH_SALT: 's'.repeat(16),
};

describe('validateEnv', () => {
  it('applies documented defaults', () => {
    const env = validateEnv({ ...base });

    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(3001);
    expect(env.STORAGE_PROVIDER).toBe('b2');
    expect(env.S3_BUCKET).toBe('noom-media');
    expect(env.S3_FORCE_PATH_STYLE).toBe(false);
    expect(env.BETTER_AUTH_BASE_PATH).toBe('/api/auth');
    expect(env.RETENTION_DAYS).toBe(30);
  });

  it('defaults the storage budget to 8 GiB, below the 10 GB free tier', () => {
    expect(validateEnv({ ...base }).GLOBAL_STORAGE_BUDGET_BYTES).toBe(8 * 1024 ** 3);
    expect(validateEnv({ ...base }).STORAGE_WARN_RATIO).toBe(0.8);
    expect(validateEnv({ ...base }).STORAGE_TRIP_RATIO).toBe(1);
  });

  it('coerces numeric and boolean strings from the environment', () => {
    const env = validateEnv({
      ...base,
      PORT: '4000',
      RETENTION_DAYS: '7',
      STORAGE_WARN_RATIO: '0.5',
      S3_FORCE_PATH_STYLE: 'true',
    });

    expect(env.PORT).toBe(4000);
    expect(env.RETENTION_DAYS).toBe(7);
    expect(env.STORAGE_WARN_RATIO).toBe(0.5);
    expect(env.S3_FORCE_PATH_STYLE).toBe(true);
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

    it.each(['GOOGLE_CLIENT_ID', 'PROXY_SHARED_SECRET', 'CRON_SECRET', 'IP_HASH_SALT'])(
      'requires %s in production',
      (key) => {
        const partial = { ...base, ...prodExtras } as Record<string, unknown>;
        delete partial[key];
        // GOOGLE_CLIENT_ID also trips the pair check; either message is a pass.
        expect(() => validateEnv(partial)).toThrow(new RegExp(key));
      },
    );

    it('allows those same secrets to be absent in development', () => {
      expect(() => validateEnv({ ...base })).not.toThrow();
    });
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

    it.each([
      ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
      ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'],
      ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'],
    ])('rejects %s without %s', (id, secret) => {
      const value = id.endsWith('URL') ? 'https://example.upstash.io' : 'value';
      expect(() => validateEnv({ ...base, [id]: value })).toThrow(
        new RegExp(`${id} and ${secret} must be set together`),
      );
    });

    it('accepts a complete provider pair', () => {
      expect(() =>
        validateEnv({ ...base, GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 'secret' }),
      ).not.toThrow();
    });
  });
});

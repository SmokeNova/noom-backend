import { z } from 'zod';

/**
 * Single source of truth for every environment variable the API reads.
 *
 * Two rules keep this honest:
 *  1. Nothing outside this file touches `process.env` — everything goes through
 *     `ConfigService<Env, true>` so a typo is a compile error, not a 3am 500.
 *  2. Anything that would silently degrade security if missing is required in
 *     production and optional in development, enforced in `prodRequired` below.
 */

const GIB = 1024 ** 3;

/** Coerces `"1" | "true" | "yes"` (and the falsy equivalents) into a boolean. */
const booleanish = z
  .union([z.boolean(), z.string()])
  .transform((v) =>
    typeof v === 'boolean' ? v : ['1', 'true', 'yes', 'on'].includes(v.trim().toLowerCase()),
  );

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /**
   * 4000 locally — the Next.js web app owns 3000. In production Render injects
   * `PORT` (10000 by default) and routes to it, so this default must stay a
   * default: pinning the port in the service config is how a Render deploy ends
   * up hanging at "in progress" with a healthy-looking process inside.
   */
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['error', 'warn', 'log', 'debug', 'verbose']).default('log'),

  // ── Database (Neon serverless Postgres) ──────────────────────────────────
  DATABASE_URL: z.string().min(1).startsWith('postgres'),

  // ── Auth (Better Auth) ───────────────────────────────────────────────────
  // 32 bytes base64 is 44 chars; 32 is the floor Better Auth will accept.
  BETTER_AUTH_SECRET: z.string().min(32),
  /**
   * The origin the BROWSER uses — the Next.js app on :3000, not this
   * deployment on :4000. Better Auth checks `Origin` headers against it.
   * See IMPLEMENTATION_PLAN §2.4.2.
   */
  PUBLIC_ORIGIN: z.string().url(),
  /**
   * The path **this API** serves auth on, which is what Better Auth's router
   * matches incoming requests against — so it must be the post-proxy path.
   *
   * The browser calls `/api/auth/*` on the web origin; the Next.js proxy strips
   * `/api` and forwards `/auth/*` here. Setting this to `/api/auth` makes every
   * auth route 404, because nothing ever arrives at that path.
   */
  BETTER_AUTH_BASE_PATH: z.string().startsWith('/').default('/auth'),

  // No OAuth client credentials: sign-in is email + password only (§7.2).

  // ── Same-origin proxy (§2.4.4) ───────────────────────────────────────────
  // Shared with the web app; the ProxyGuard rejects requests without it.
  PROXY_SHARED_SECRET: z.string().min(16).optional(),

  // ── Object storage (Backblaze B2 via its S3-compatible API, §2.7) ────────
  // Deliberately provider-neutral names: swapping to R2/MinIO is env-only.
  STORAGE_PROVIDER: z.enum(['b2', 'r2', 's3', 'minio']).default('b2'),
  S3_ENDPOINT: z.string().url(),
  S3_REGION: z.string().min(1).default('us-west-004'),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_BUCKET: z.string().min(1).default('noom-media'),
  S3_FORCE_PATH_STYLE: booleanish.default(false),

  // ── Storage governor (§2.6.4) — the control that keeps this project free ─
  GLOBAL_STORAGE_BUDGET_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(8 * GIB),
  STORAGE_WARN_RATIO: z.coerce.number().gt(0).lte(1).default(0.8),
  STORAGE_TRIP_RATIO: z.coerce.number().gt(0).lte(1).default(1.0),

  // ── Rate limiting (Upstash Redis) ────────────────────────────────────────
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),

  // ── Scheduled jobs + misc ────────────────────────────────────────────────
  /**
   * Only needed if a scheduled job is triggered over HTTP from outside.
   *
   * It no longer is by default: on Render the API is a long-lived process, so
   * §15.3's jobs run in-process on `@nestjs/schedule` with no endpoint and no
   * shared secret to leak. The one job that may still want an external trigger
   * is the storage reconcile, which §2.6.4 deliberately wants running *outside*
   * the ledger it audits — hence keeping this here rather than deleting it.
   *
   * Not in `prodRequired`: an unset value means "no externally-triggered job",
   * which is a valid and currently correct configuration.
   */
  CRON_SECRET: z.string().min(16).optional(),
  /** Salt for the daily-rotating IP hash on view rows — never store raw IPs. */
  IP_HASH_SALT: z.string().min(16).optional(),
  SENTRY_DSN: z.string().url().optional(),
  SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0.1),
  RETENTION_DAYS: z.coerce.number().int().positive().default(30),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Optional in development so `npm run start:dev` works with a half-filled
 * `.env`, mandatory in production because each one is a security control.
 */
const prodRequired = [
  'PROXY_SHARED_SECRET',
  'IP_HASH_SALT',
] as const satisfies readonly (keyof Env)[];

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);

  if (!parsed.success) {
    throw new Error(`Invalid environment:\n${formatIssues(parsed.error)}`);
  }

  const env = parsed.data;

  const missing = prodRequired.filter((key) => env[key] === undefined);
  if (env.NODE_ENV === 'production' && missing.length > 0) {
    throw new Error(
      `Invalid environment:\n${missing.map((k) => `  - ${k}: required in production`).join('\n')}`,
    );
  }

  if (env.STORAGE_WARN_RATIO > env.STORAGE_TRIP_RATIO) {
    throw new Error(
      'Invalid environment:\n  - STORAGE_WARN_RATIO must be <= STORAGE_TRIP_RATIO ' +
        '(warning has to fire before the kill switch, not after)',
    );
  }

  // Half a Redis config fails at the first rate-limited request, which is a
  // confusing place to discover a typo. Fail at boot instead.
  assertPair(env, 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN');

  return env;
}

function assertPair(env: Env, a: keyof Env, b: keyof Env): void {
  const hasA = env[a] !== undefined;
  const hasB = env[b] !== undefined;
  if (hasA !== hasB) {
    throw new Error(
      `Invalid environment:\n  - ${a} and ${b} must be set together (got only ${hasA ? a : b})`,
    );
  }
}

function formatIssues(error: z.ZodError): string {
  return error.issues.map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`).join('\n');
}

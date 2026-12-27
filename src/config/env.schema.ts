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

const TRUTHY = ['1', 'true', 'yes', 'on'];
const FALSY = ['0', 'false', 'no', 'off', ''];

/**
 * Coerces `"1" | "true" | "yes" | "on"` (and the falsy equivalents) into a
 * boolean, and **rejects anything else**.
 *
 * Treating every unrecognised string as `false` would be the friendlier-looking
 * choice and the wrong one: `S3_FORCE_PATH_STYLE=treu` would quietly mean the
 * opposite of what was written, which is exactly the class of bug rule 1 above
 * exists to prevent. A typo has to fail at boot or the "validated at boot"
 * guarantee only covers the variables nobody misspells.
 */
const booleanish = z.union([z.boolean(), z.string()]).transform((v, ctx) => {
  if (typeof v === 'boolean') return v;

  const normalised = v.trim().toLowerCase();
  if (TRUTHY.includes(normalised)) return true;
  if (FALSY.includes(normalised)) return false;

  ctx.addIssue({
    code: 'custom',
    message: `expected a boolean (${[...TRUTHY, ...FALSY.filter(Boolean)].join(', ')}), got "${v}"`,
  });
  return z.NEVER;
});

/** Trims, and reads `KEY=` as not set, which is how a setting gets switched off. */
const blankAsUnset = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (typeof value === 'string' ? value.trim() || undefined : value), schema);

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
  /** Sending-only key restricted to the verified noom.maazimran.dev domain. */
  RESEND_API_KEY: z.string().min(1),
  AUTH_EMAIL_FROM: z.email().default('no-reply@noom.maazimran.dev'),
  // The path this API serves auth on is not configurable: Better Auth's router,
  // the controller's route prefix and the body-parser skip must all agree, and
  // two of the three are code. It lives in `AUTH_BASE_PATH` (§7.1).

  // No OAuth client credentials: sign-in is email + password only (§7.2).

  // ── Same-origin proxy (§2.4.4) ───────────────────────────────────────────
  // Shared with the web app; the ProxyGuard rejects requests without it.
  PROXY_SHARED_SECRET: z.string().min(16).optional(),
  NOOM_ADMIN_SECRET: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),

  // Emergency maintenance flag (Upstash Redis). The application only reads it.
  UPSTASH_REDIS_REST_URL: z.url().startsWith('https://').optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
  MAINTENANCE_REDIS_KEY: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[A-Za-z0-9:_-]+$/)
    .default('noom:maintenance'),
  MAINTENANCE_POLL_INTERVAL_MS: z.coerce.number().int().min(1_000).max(60_000).default(10_000),
  MAINTENANCE_REDIS_TIMEOUT_MS: z.coerce.number().int().min(100).max(5_000).default(1_500),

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

  /**
   * Comma-separated `user.id` values allowed to read `/system/storage` and flip
   * the upload kill switch by hand (§2.6.4 step 6).
   *
   * Ids and not email addresses: legacy accounts may still be unverified, and
   * account email is mutable. Unset means nobody, which is the correct
   * default — every control that actually protects the free tier works with no
   * operator configured.
   */
  ADMIN_USER_IDS: z.string().optional(),

  // ── AI (§12) — Google AI Studio / Gemini ─────────────────────────────────
  /**
   * The whole feature flag for transcripts, chapters and AI titles.
   *
   * **Optional, and unset is a supported configuration**: `GET /me` reports
   * `aiEnabled: false`, the web app hides every AI affordance, and
   * `POST /videos/:id/transcript` answers 503 rather than 500. Recording,
   * sharing and views have no dependency on it — the plan's §12.4
   * point 1 promised AI would be optional, and this is where that is true or
   * not.
   *
   * A key from AI Studio, so the free tier applies and the project stays at $0.
   */
  GENAI_API_KEY: z.string().min(20).optional(),
  /**
   * Pinned rather than tracking an alias like `gemini-flash-latest`. A model
   * upgrade changes both the cost per call and the shape of what comes back,
   * and neither is something that should happen because a Tuesday passed.
   */
  GENAI_MODEL: z.string().min(1).default('gemini-3.6-flash'),
  /**
   * Ceiling on one generation. ~10 s is typical for a 5-minute recording, so
   * this is not a latency budget — it is the guarantee that a provider which
   * accepts the request and never answers cannot pin a `generating` row and its
   * audio buffer in a 512 MB instance forever.
   */
  GENAI_TIMEOUT_MS: z.coerce.number().int().positive().default(120_000),

  // ── AI gateway — optional replacement for calling Gemini directly ────────
  /**
   * Set **both** to send transcription through the AI gateway instead of Google;
   * set neither to keep the Gemini behaviour above. One without the other fails
   * at boot (see `validateEnv`), and an empty value counts as unset.
   *
   * `GENAI_TIMEOUT_MS` stays the ceiling on one generation either way.
   */
  AI_GATEWAY_URL: blankAsUnset(
    z
      .url()
      .regex(
        /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)([:/]|$))/,
        'must be an https URL (http is allowed for localhost only)',
      )
      .optional(),
  ),
  AI_GATEWAY_API_KEY: blankAsUnset(z.string().min(20).optional()),

  // Rate limiting needs no configuration: it is in-process now (§14.2), which
  // a single-instance deployment makes correct. No Redis, no credentials.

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
  SENTRY_RELEASE: z.string().min(1).optional(),
  SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0.05),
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
  'UPSTASH_REDIS_REST_URL',
  'UPSTASH_REDIS_REST_TOKEN',
] as const satisfies readonly (keyof Env)[];

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);

  if (!parsed.success) {
    throw new Error(`Invalid environment:\n${formatIssues(parsed.error)}`);
  }

  const env = parsed.data;

  const redisPair = [env.UPSTASH_REDIS_REST_URL, env.UPSTASH_REDIS_REST_TOKEN];
  if (redisPair.some(Boolean) && !redisPair.every(Boolean)) {
    throw new Error(
      'Invalid environment:\n  - UPSTASH_REDIS_REST_URL and ' +
        'UPSTASH_REDIS_REST_TOKEN must be set together',
    );
  }

  if (Boolean(env.AI_GATEWAY_URL) !== Boolean(env.AI_GATEWAY_API_KEY)) {
    throw new Error(
      'Invalid environment:\n  - AI_GATEWAY_URL and AI_GATEWAY_API_KEY must be set together ' +
        '(set both to use the AI gateway, or neither to use Gemini directly)',
    );
  }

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

  return env;
}

function formatIssues(error: z.ZodError): string {
  return error.issues.map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`).join('\n');
}

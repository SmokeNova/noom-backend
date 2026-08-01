# Noom API

NestJS backend for **Noom**, a Loom-style async video messaging app. Record a screen capture in
the browser, get a shareable link, collect timestamped comments.

The frontend lives in a separate repository (`noom-frontend`, Next.js 16). The full product and
architecture spec is `IMPLEMENTATION_PLAN.md`, one directory up — section numbers referenced
throughout this repo (`§2.6.4`, `§14.1`, …) point there.

**Status: baseline infrastructure complete.** Config, database schema, auth, object storage,
rate limiting, and the cross-cutting layer are in place and tested. Feature routes (videos,
upload, sharing, comments, views, transcripts, folders) are not built yet — see
[Roadmap](#roadmap).

---

## Stack

| Concern        | Choice                                                                   |
| -------------- | ------------------------------------------------------------------------ |
| Framework      | NestJS 11, Express adapter                                               |
| Language       | TypeScript 5.9, strict-ish (`strictNullChecks`, `noImplicitAny`)         |
| Database       | Neon serverless Postgres                                                 |
| ORM            | Drizzle ORM + drizzle-kit migrations                                     |
| Auth           | Better Auth 1.6, email + password (Argon2id), tables in our own Postgres |
| Object storage | **Backblaze B2** via its S3-compatible API                               |
| Validation     | Zod 4 + `nestjs-zod` (global `ZodValidationPipe`)                        |
| Rate limiting  | Upstash Redis (`@upstash/ratelimit`) sliding window                      |
| Errors         | Sentry                                                                   |
| Tests          | Vitest + Supertest                                                       |
| Hosting        | Vercel serverless function                                               |

Everything runs on free tiers, with no purchased domain.

---

## Architecture in five points

**1. The browser never talks to this API directly.** It calls the Next.js app, which proxies
`/api/*` here server-to-server. That is not a stylistic choice: `vercel.app` is on the Public
Suffix List, so two `*.vercel.app` hosts are _cross-site_ and a session cookie set by this host
would be third-party — blocked outright by Safari. Collapsing to one origin makes the cookie
host-only and first-party in every browser (§2.4.2).

Consequences visible in this repo: CORS is disabled (`origin: false`), a `ProxyGuard` rejects
anything missing `x-proxy-secret`, and `X-Robots-Tag: noindex` is set on every response.

**2. Video bytes never transit this API.** The browser uploads directly to B2 through presigned
multipart URLs and streams playback from presigned GETs. Every request here is a short metadata
operation, which is what makes a 10-second serverless function limit a non-issue — and what makes
the whole thing free.

**3. Storage is governed by us, not by the provider.** The free tier is 10 GB; we budget 8 GiB and
keep a global byte ledger with a reservation-based admission gate, so N concurrent uploads cannot
each see "there's room" and all pass. The schema for this is in place
(`app_state`, `upload_reservations`); the service that uses it lands in Phase 2 (§2.6.4).

**4. Object storage sits behind one port.** `StorageProvider` in `src/storage/` is the only seam;
an ESLint rule forbids `@aws-sdk/*` imports anywhere else. Every candidate provider except
Cloudinary speaks S3, so switching is a new adapter plus an env change.

**5. Config is validated at boot.** `src/config/env.schema.ts` is the single source of truth. A
missing or malformed variable crashes the process with a readable message rather than surfacing
later as a 500, and an ESLint rule keeps `process.env` out of the rest of `src/`.

### Authentication

Sign-in is **email + password only**. No Google, no GitHub, no OAuth of any kind.

Passwords are **hashed, never encrypted** — the distinction is the whole point. Encryption is
reversible, so holding the key means holding every password; hashing is one-way, and verifying a
login means hashing the attempt and comparing digests. Nothing in this codebase can recover a
password from the database.

The algorithm is **Argon2id** (`src/auth/password.ts`), the OWASP Password Storage Cheat Sheet's
first choice, at its recommended baseline of 19 MiB memory / 2 iterations / 1 lane. Two properties
matter and both come from the library:

- a fresh random **salt** per hash, so two users with the same password get different digests and
  precomputed rainbow tables are useless;
- a self-describing **PHC string** — `$argon2id$v=19$m=19456,t=2,p=1$<salt>$<digest>` — so the
  parameters travel with the hash. Raising the cost later stays backwards compatible, because
  verification reads the parameters out of the stored value rather than assuming today's.

Better Auth stays despite OAuth going away. Dropping social sign-in removes the OAuth dance, not
the hard part: session tokens, `HttpOnly`/`SameSite`/`Secure` cookies, sliding expiry, CSRF origin
checks and the DB adapter all remain, and each is a place to introduce a vulnerability quietly.
`emailAndPassword.password` lets us supply the Argon2id hasher, so we keep the risky machinery and
still own the part we care about.

**Not enabled, because there is no way to send email:** address verification and password reset.
Without a domain there is no transactional mail provider, so a verification link would never
arrive and "forgot password" would dead-end. Adding a provider (Resend, Postmark, SES) is the
single change that turns both on. Until then the web app should not show a "forgot password?"
link.

### Deliberate deviations from the plan

| Plan says                                            | We do                                                     | Why                                                                                                                                                                                                                                                                                                        |
| ---------------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cloudflare R2                                        | **Backblaze B2**                                          | R2 requires a card on file and has no spend cap — crossing 10 GB bills you. B2 needs no card and enforces **daily dollar caps**, returning `403 cap_exceeded` instead of a charge. Same 10 GB free storage. The cost: egress is 3× stored bytes/month (~24 GB at our budget) rather than unlimited (§2.7). |
| Drizzle `neon-http` driver                           | **`pg` (node-postgres)**                                  | The storage governor's admission gate needs a real interactive transaction (`SELECT … FOR UPDATE` on `app_state`, then conditional writes). `neon-http` is one statement per round trip and cannot express that. Point `DATABASE_URL` at Neon's **pooled** endpoint and keep `max: 1`.                     |
| Nightly reconcile via Cloudflare GraphQL Analytics   | **`ListObjectsV2` sum** (`StorageProvider.bucketUsage()`) | B2 has no equivalent analytics API. Summing object sizes is provider-agnostic, needs no extra credential, and costs one Class C transaction per 1000 objects.                                                                                                                                              |
| pnpm monorepo with `packages/db` + `packages/shared` | **Two standalone repos**                                  | Frontend and backend are separate repositories here. Shared constants (`QUOTAS`, `RECORDING`) live in `src/common/constants/` and are mirrored on the frontend; that duplication is the price of the split, and `quotas.spec.ts` asserts the arithmetic so a drift shows up as a failing test.             |
| `@better-auth/cli generate` for the auth tables      | **A parity test** (`src/db/schema/auth.spec.ts`)          | The CLI loads a module-level `auth` export; ours is a `createAuth(db, env)` factory. The test compares our Drizzle tables against Better Auth's own `getAuthTables()` on every CI run, which beats remembering to re-run a generator after an upgrade.                                                     |
| Google OAuth sign-in                                 | **Email + password only**                                 | Requirements changed. Removes the Google Cloud project, the consent screen, the redirect-URI registration and the account-linking attack surface entirely; adds the obligation to store passwords correctly, which `src/auth/password.ts` discharges with Argon2id.                                        |
| Class-validator `ValidationPipe` alongside Zod       | **Zod only**                                              | Running both breaks `createZodDto` classes — `ValidationPipe` sees no decorator metadata and, with `whitelist: true`, strips every property. Use `.strict()` on request schemas for the same effect.                                                                                                       |

---

## Layout

```
api/index.ts               Vercel entrypoint — caches the app across warm invocations
drizzle/                   Generated SQL migrations + one hand-written migration
scripts/setup-bucket.ts    Applies bucket CORS + lifecycle rules (npm run storage:setup)
src/
├─ main.ts                 Local dev server
├─ bootstrap.ts            Shared app factory (helmet, CORS, body parsers, middleware)
├─ instrument.ts           Sentry init — imported first, before anything else
├─ config/                 Zod env schema + global ConfigModule
├─ db/
│  ├─ schema/              Drizzle tables, one file per domain
│  └─ database.module.ts   Pool + Drizzle client providers
├─ auth/                   Better Auth instance, Argon2id hasher, controller, guards
├─ storage/                StorageProvider port + S3/B2 adapter + key builders
├─ ratelimit/              Upstash service, @RateLimit decorator, guard
├─ common/                 Exception filter, logging interceptor, ProxyGuard, ids, QUOTAS
└─ health/                 GET /health — pings Postgres and object storage for real
```

Feature modules (`videos/`, `upload/`, `comments/`, `views/`, `sharing/`, `transcripts/`,
`folders/`, `cron/`) join `src/` as each phase below is built.

---

## Getting started

Requires **Node ≥ 22.12** — `better-auth` is ESM-only, and this project is CommonJS, so it relies
on Node's `require(esm)` support. Vercel's Node 22 runtime satisfies this.

```bash
npm install
cp .env.example .env      # then fill it in — see below
npm run db:migrate        # apply migrations to your Neon database
npm run storage:setup     # apply bucket CORS + lifecycle rules
npm run start:dev         # http://localhost:4000
```

This API listens on **4000**, leaving **3000** to the Next.js web app. `PUBLIC_ORIGIN` stays
`http://localhost:3000` — it is the origin the _browser_ uses, and the browser never calls :4000
directly.

Verify:

```bash
curl http://localhost:4000/health
```

`/health` returns **200** when Postgres and object storage both answer and **503** when either
does not — with the body naming which probe failed, either way.

### Scripts

| Command                 | Does                                               |
| ----------------------- | -------------------------------------------------- |
| `npm run start:dev`     | Watch-mode dev server                              |
| `npm run build`         | Compile to `dist/`                                 |
| `npm run typecheck`     | `tsc --noEmit`                                     |
| `npm run lint`          | ESLint with `--fix`                                |
| `npm test`              | Full Vitest suite — no network, no database needed |
| `npm run test:cov`      | Coverage report                                    |
| `npm run db:generate`   | Generate a migration from schema changes           |
| `npm run db:migrate`    | Apply pending migrations                           |
| `npm run db:studio`     | Drizzle Studio                                     |
| `npm run storage:setup` | Apply bucket CORS + lifecycle rules                |

---

## What you need to provision

Four accounts. Only the first two are required to boot; the rest can wait. There is **no Google
Cloud project to create** — that requirement disappeared with OAuth.

### 1. Neon — Postgres (required)

1. Create a project at [neon.tech](https://neon.tech) (free plan: 0.5 GB, scale-to-zero).
2. Copy the **pooled** connection string — the host containing `-pooler`.
3. → `DATABASE_URL`

> The unpooled string also works but opens a fresh connection per invocation. Use the pooled one.

### 2. Backblaze B2 — object storage (required)

1. Sign up at [backblaze.com/cloud-storage](https://www.backblaze.com/cloud-storage). **No card
   needed.**
2. Create a **private** bucket. Names are globally unique, so `noom-media` is likely taken —
   pick `noom-media-<something>` and put it in `S3_BUCKET`.
3. From the bucket detail page, copy the **Endpoint** (e.g. `s3.us-west-004.backblazeb2.com`).
   → `S3_ENDPOINT` (prefix `https://`) and `S3_REGION` (the `us-west-004` part).
4. **Application Keys → Add a New Application Key.** Scope it to this bucket only, with read and
   write. Copy both halves immediately — the secret is shown once.
   → `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`
5. **Caps & Alerts → set every daily cap to its minimum.** This is the reason B2 was chosen over
   R2: past the cap B2 returns `403 cap_exceeded` and refuses the operation, so the account cannot
   generate a bill. Do not skip this step.
6. Fill in `S3_*` in `.env`, then run:

   ```bash
   npm run storage:setup -- https://<your-web-app>.vercel.app
   ```

   That applies both bucket-level settings for you (see below). Re-running is safe — it replaces
   the configuration rather than appending to it.

#### What `storage:setup` configures, and why both parts matter

**CORS rules.** The browser uploads video parts _directly_ to B2 — that is what keeps a 150 MB
upload away from a 10-second serverless function. A cross-origin `PUT` is blocked unless the
bucket allows it. The rule permits `GET`/`PUT`/`HEAD` from your web origins and, critically,
**exposes the `ETag` header**. This is the step everyone misses: `CompleteMultipartUpload` must
send back the ETag of every part, the browser receives those on the `PUT` responses, but
cross-origin JavaScript cannot _read_ a response header unless it is explicitly exposed. Without
it `getResponseHeader('ETag')` returns null and every multipart upload fails at the final step,
with an error that points nowhere near CORS.

**A lifecycle rule aborting incomplete multipart uploads after 1 day.** When someone closes the
tab mid-upload, the parts already sent stay in the bucket — invisible to `ListObjects`, fully
billed. B2 does **not** clean these up on its own. Without the rule they accumulate forever and
quietly eat the free tier the storage governor exists to protect (§8.2).

> B2 only accepts S3 lifecycle configuration on versioning-enabled buckets. If that call fails the
> script says so and continues; set the rule by hand under **Bucket Settings → Lifecycle
> Settings**. The CORS half will already have been applied.

### 3. Upstash — Redis (optional locally, required in production)

1. Create a Redis database at [upstash.com](https://upstash.com) (free: 500k commands/month).
2. Copy the **REST** URL and token → `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`.

Left unset, rate limiting logs a warning at boot and allows everything. `NODE_ENV=production`
still boots without it, but do set it — serverless invocations share no memory, so Redis is the
only place a cross-instance counter can live.

### 4. Sentry (optional)

Create a Node project → copy the DSN → `SENTRY_DSN`. Unset means the SDK no-ops.

### Secrets you generate yourself

```bash
openssl rand -base64 32   # BETTER_AUTH_SECRET
openssl rand -hex 24      # PROXY_SHARED_SECRET  (must match the web app)
openssl rand -hex 24      # CRON_SECRET
openssl rand -hex 24      # IP_HASH_SALT
```

`PROXY_SHARED_SECRET`, `CRON_SECRET` and `IP_HASH_SALT` are optional in development and
**required** when `NODE_ENV=production` — `validateEnv` refuses to boot without them.

Rotating `BETTER_AUTH_SECRET` signs everyone out. It does **not** invalidate stored passwords —
those are salted Argon2id hashes and carry no dependency on it.

---

## Testing

```bash
npm test              # everything
npm run test:e2e      # HTTP-level only
npm run test:cov      # with coverage
```

The whole suite runs offline. The e2e spec boots the real `AppModule` — app-wide guard, pipe,
interceptor and filter included — and overrides only Postgres, object storage and the auth
instance, so composition mistakes surface without a network.

The auth path was additionally verified by hand against real Neon and a running server: sign-up,
sign-in, session resolution from the cookie, wrong password (401), password under the minimum
(400), duplicate email (422), and a request bypassing the proxy (403). The row written to
`account.password` was inspected directly and is an Argon2id PHC string with the configured
parameters — no plaintext. An unknown email returns exactly the same 401 body as a wrong password,
so sign-in does not leak which addresses are registered.

Not yet present, and deliberately so: Testcontainers integration tests. They arrive with the
storage governor in Phase 2, where the thing worth testing (N concurrent `upload/init` calls
against a budget with room for one must produce exactly one success) actually needs a real
Postgres (§21).

---

## Conventions

**Branches:** `<type>/<short-kebab-case-description>` — `feat/`, `fix/`, `chore/`, `docs/`,
`refactor/`, `test/`, `perf/`, `build/`, `ci/`, `style/`, `revert/`, `hotfix/`.

```
feat/storage-governor    fix/presigned-url-expiry    chore/bump-nestjs
```

**Commits:** Conventional Commits, enforced by commitlint on `commit-msg`.

**The `pre-commit` hook** checks the branch name, lints and formats staged files, type-checks the
whole project, and runs the tests. Type-checking is there because `lint-staged` only sees staged
files and so cannot catch a change that breaks a _different_ file's types — the most common way a
red build reaches CI.

---

## Deployment

Deploy as a **separate Vercel project** from the frontend. `api/index.ts` is the entrypoint;
`vercel.json` rewrites everything to it. The app instance is cached at module scope, so warm
invocations skip the Nest bootstrap entirely (cold start ~200–400 ms).

Set every variable from `.env.example` in the Vercel project, with `PUBLIC_ORIGIN` pointing at the
**web** deployment and `PROXY_SHARED_SECRET` matching it.

**The trade-off, stated plainly:** serverless means no long-lived process. No `@nestjs/schedule`
cron, no in-memory caches, no queue workers. Nothing in the feature set needs them — scheduled
jobs run as Vercel Cron hitting `CRON_SECRET`-guarded routes (§15.3).

---

## Known gaps

- **Better Auth advisories.** `npm audit` flags several against `better-auth <= 1.7.0-rc.1` with
  no fix available, because 1.6.25 is the newest stable release. Most concern plugins we do not
  enable (`oidcProvider`, `mcp`, `magic-link`, `email-OTP`, `organization`, SCIM, admin,
  anonymous). The OAuth auto-link advisory (`GHSA-g38m-r43w-p2q7`) no longer applies at all now
  that no social provider is configured — there is nothing to link. Re-check when 1.7.0 ships.
- **No email verification and no password reset.** Both are switched off because there is no
  domain and so no way to deliver a message. An address is therefore not proven to belong to
  whoever typed it, and a forgotten password cannot be recovered. Nothing emails other people or
  treats `user.email` as an identity claim, so the blast radius is a junk account — but adding a
  transactional email provider is what closes this properly.
- **Online password guessing.** `/auth/sign-in/email` is a guessing target in a way an OAuth
  redirect never was. Better Auth's per-instance limiter is a backstop only; serverless
  invocations share no memory, so configure Upstash before this is public.
- **No edge caching.** Playback streams from origin on every view. Edge caching needs a custom
  domain, which the zero-cost constraint rules out. One-line fix if a domain ever appears.
- **B2 egress is finite** (3× stored bytes/month, ~24 GB at an 8 GiB budget ≈ 250 plays of a 95 MB
  video). R2's unconditional free egress is genuinely better; the daily hard cap is what bought
  billing safety instead.
- **Signup will need an allowlist or invite code** before this is public. A video host with no
  moderation is an obvious target, and the allowlist is a storage control as much as an abuse
  control — it makes the set of principals who can cause a write enumerable (§14.3).

---

## Roadmap

Phases from `IMPLEMENTATION_PLAN.md` §20. Each ends with something demonstrable.

- [x] **Phase 0 — Foundation.** Nest skeleton, `/health`, Drizzle schema + first migration, auth
      wired, storage port, rate limiting, config validation, security middleware.
- [ ] **Phase 1 — Auth.** Sign-up / sign-in screens, `user_profile` creation hook, `GET /me`,
      protected routes, session surviving a hard refresh in Safari.
- [ ] **Phase 2 — Record & upload.** Multipart upload, per-user quotas, and the storage governor
      built in from the first upload, not retrofitted.
- [ ] **Phase 3 — Playback.** Presigned GETs, seeking correct in Chrome/Firefox/Safari.
- [ ] **Phase 4 — Sharing.** `VideoAccessGuard`, password protection, email grants, embeds.
- [ ] **Phase 5 — Comments & views.** Timestamped threads, reactions, view sessions, analytics.
- [ ] **Phase 6 — Folders & library.** Tree, search, sort, pagination, quota meter.
- [ ] **Phase 7 — AI.** Puter.js transcription, chapters, transcript search.
- [ ] **Phase 8 — Hardening.** Cron jobs, CSP, error states, accessibility, docs.

# Noom API architecture and operations

How the API is put together and run: request flow, API surfaces, quotas, local development,
migrations, deployment and operational notes. The project overview is in the [README](../README.md).

## Request architecture

The browser does not call this service directly. The Next.js frontend proxies same-origin
`/api/*` requests to this API and includes `PROXY_SHARED_SECRET`. This keeps browser cookies
first-party and lets the API reject requests that bypass the frontend proxy.

Large recording bytes also avoid both application servers:

1. the authenticated frontend creates a recording draft;
2. this API reserves global storage budget and returns multipart signed URLs;
3. the browser uploads parts directly to the bucket;
4. the API verifies the stored object and commits the upload;
5. deletion permanently removes all object versions before releasing quota; scheduled jobs retry
   interrupted media cleanup, abandon expired uploads, and reconcile accounting drift.

Transcription is optional. The browser extracts audio locally and sends only that smaller audio
blob to the transcript endpoint. A deployment with neither `GENAI_API_KEY` nor the AI gateway
settings remains fully usable for recording, playback, sharing, and analytics.

## Transcription providers

The API picks one provider at startup. Both produce the same transcript, chapters, summary and
suggested title, checked by the same validation and timestamp clamping.

| Settings present                        | Provider                           |
| --------------------------------------- | ---------------------------------- |
| `AI_GATEWAY_URL` + `AI_GATEWAY_API_KEY` | The AI gateway (OpenAI-compatible) |
| Neither, with `GENAI_API_KEY`           | Google Gemini directly             |
| Neither, without `GENAI_API_KEY`        | None: AI features are switched off |
| Only one gateway setting                | The app refuses to start           |

To switch back to Gemini, remove both gateway settings and redeploy. No data changes.

### How the gateway is used

The app asks for a Pulsar model, and the gateway decides which real models and providers serve it, in
order. The key must be allowed to use `pulsar` and `pulsar-smart`, which `GET /v1/models` lists.

| Step                         | Endpoint                   | Model          |
| ---------------------------- | -------------------------- | -------------- |
| Main route                   | `/v1/chat/completions`     | `pulsar`       |
| Backup route, speech-to-text | `/v1/audio/transcriptions` | `pulsar`       |
| Backup route, text           | `/v1/chat/completions`     | `pulsar-smart` |

1. **Main route:** one chat request with the audio inline, answering with JSON.
2. **Backup route**, when the main one fails in a way another route can fix: speech-to-text
   for timed segments, then a text model for chapters, summary and title. The text model picks
   chapters by segment number, so timestamps only ever come from speech-to-text. No timed segments
   means the run fails; times are never guessed.

`pulsar` reads a text request to choose which models suit it, so a transcript that mentions code could
be sent to coding models. The text step uses `pulsar-smart`, which always makes the same choice.

Pulsar chooses before the call and does not switch to speech-to-text when the audio models fail, so
the backup route is the app's job.

The backup runs for timeouts, network failures, 5xx, every suitable model being rate-limited, no
capable model, every model rejecting the request, mid-answer failures and unusable output. It does
not run for a bad key, a model the key may not use or that does not exist, audio that is too large, or
a limit on the app's own key.

Chat requests are always streamed, because the gateway drops a non-streaming provider answer after
about 25 s. `GENAI_TIMEOUT_MS` (default 120 s) caps the whole generation. Within it the main route
gets up to 65 s, speech-to-text up to 40 s and the text model up to 45 s, all far inside the
10-minute window after which a `generating` row is treated as abandoned. There are no retries in
the app; failover between providers is the gateway's job.

`transcripts.model` stores the model the gateway says answered, or the name that was asked for if it
does not say. The backup route stores `<speech-to-text>+<text>`, shortened to fit the column. It is a
record for operators; nothing reads it. Log lines for a failed gateway call carry the step, status,
error code and request id, which the gateway dashboard can be searched by. Keys, audio, transcripts and
response bodies are never logged.

Speech-to-text providers vary in which containers they read. The web app sends Ogg Opus; WebM,
MP3, MP4/M4A, WAV and FLAC are commonly supported, while raw AAC often is not, so an AAC upload may
have no working backup route. Which models are available, and so which types work, is configured in
the gateway.

## Main API surfaces

All authenticated routes require the session resolved by Better Auth.

| Surface     | Routes                                                                           |
| ----------- | -------------------------------------------------------------------------------- |
| Auth        | `/auth/*`                                                                        |
| Profile     | `GET /me`, `POST /me/onboarding`, `PATCH /me/preferences`, profile/avatar routes |
| Library     | `GET /videos`, `POST /videos`, `GET/PATCH/DELETE /videos/:id`                    |
| Upload      | `/videos/:id/upload/*`, `/videos/:id/thumbnail-url`                              |
| Sharing     | `GET /watch/:slug`, playback, download, transcript, and view-session routes      |
| AI          | owner transcript generation and AI-title decision routes                         |
| Analytics   | `GET /videos/:id/analytics` and view heartbeats                                  |
| Operations  | health checks and operator-only storage state/kill-switch routes                 |
| Maintenance | status/SSE endpoints; a global guard returns 503 while the flag is enabled       |

The public access guard has one intentionally small rule set:

- an owner can access either visibility;
- an anonymous or signed-in viewer can access a ready `link` recording;
- every other public read returns the same not-found response.

This avoids exposing whether a guessed private slug exists.

## Product defaults

Onboarding persists two settings on `user_profile`:

- `default_visibility` (`private` or `link`);
- `transcripts_enabled`, which defaults to `false` for new accounts.

When no AI provider is configured, onboarding skips the transcript step and persists that default
as off. The recording and sharing product remains fully usable.

`POST /videos` consumes the visibility default. The frontend uses the transcript preference after
upload when deciding whether to submit extracted audio. Both settings are also editable through
`PATCH /me/preferences` and therefore follow the account across devices.

## Error reporting

Sentry is optional and only sends events in production when `SENTRY_DSN` is set. Unhandled request
failures are reported once at the global exception filter; caught background-job, storage-cleanup,
profile-media, and transcript-provider failures use the shared `ErrorReporter`. Expected 4xx
refusals, named capacity/kill-switch responses, and ordinary health-probe failures are not sent.

Telemetry never includes request bodies, cookies, authorization headers, email addresses,
recording titles/descriptions, transcript content, signed URLs, or storage keys. `SENTRY_RELEASE`
is optional and performance tracing defaults to a 5% sample through
`SENTRY_TRACES_SAMPLE_RATE=0.05`.

## Quotas and storage safety

The portfolio deployment is intentionally bounded:

- 10 recordings per user;
- 5 minutes per recording;
- 150 MiB maximum object size;
- 10 transcript generations per user;
- 8 GiB global storage budget by default.

Client checks are user experience; this API is the enforcement point. Storage admission uses a
transactional reservation ledger so concurrent uploads cannot collectively cross the global
budget. A kill switch stops new bytes while keeping existing playback and links online.

## Local development

Requirements:

- Node.js 22.12 or newer;
- PostgreSQL;
- an S3-compatible bucket for real uploads.

Install and configure:

```bash
npm ci
cp .env.example .env
```

At minimum, set the database, auth, frontend origin, proxy secret, and storage variables described
in `.env.example`. `GENAI_API_KEY`, the two `AI_GATEWAY_*` settings and `SENTRY_DSN` are optional.

Apply migrations and start:

```bash
npm run db:migrate
npm run start:dev
```

The API listens on `http://localhost:4000` by default. The web frontend normally owns port 3000.

### Authentication email

Authentication email always uses Resend, including local development. Create a sending-only API key
restricted to the verified `noom.maazimran.dev` domain and set `RESEND_API_KEY` in the backend
environment. The sender defaults to `Noom <no-reply@noom.maazimran.dev>`; the API key stays only in
the backend. `PUBLIC_ORIGIN` must be the running web app because password-reset links return through
its `/api/auth` proxy.

Accounts created before verification was enabled have `emailVerified=false`. Those users must
request a verification code before their next sign-in. Password resets do not bypass verification.

## Database migrations

Drizzle schema modules live in `src/db/schema`; committed SQL lives in `drizzle`.

```bash
npm run db:generate -- --name=<migration_name>
npm run db:migrate
```

Migration `0010_simplify_product_scope.sql` converts retired `restricted` values to `private`,
narrows the visibility enum, removes folders/comments/access-grant tables, and drops the retired
video sharing columns. Apply it before deploying the matching frontend and backend versions.

## Production release on Render

`render.yaml` defines a Free web service in Singapore, pins Node 22, and disables automatic
deploys so database changes can be applied in a controlled order. Create a Blueprint instance
from this repository and fill in every `sync: false` value that the production environment
requires, including both Upstash REST variables. Use Neon's pooled connection string for the
service. Set `PUBLIC_ORIGIN` to the final HTTPS frontend origin; set the identical
`PROXY_SHARED_SECRET` on Render and Vercel. Configure a verified Resend sending domain before
testing email verification and password reset.

For a release with schema changes, make a Neon backup branch, rehearse the migration on a
separate branch, and run `npm run db:migrate` against the live branch from a local checkout with
`DATABASE_URL` set to that branch. Verify `drizzle.__drizzle_migrations` and application data,
then deploy the matching backend and frontend commits. Backend pull requests run lint and tests.
Each commit pushed to `main` runs tests, then build, then triggers Render for that exact commit
through the `RENDER_DEPLOY_HOOK_URL` GitHub Actions secret. Keep Render Auto-Deploy set to Off so
commits cannot bypass CI. For schema changes, apply and verify the migration before merging the
matching backend code so Render cannot deploy it ahead of the database change. Do not run `db:push`
on production.
The existing production database has already applied migrations through `0011` as part of the
2026-09 pre-release rehearsal and cleanup; re-running the committed migration command is
idempotent, but still check which migration records are present before each release.

With `PUBLIC_ORIGIN` set to the final domain, run `npm run storage:setup -- https://your-web-origin`
once from a credentialed local checkout and inspect its output. The script replaces bucket CORS
and lifecycle configuration, allowing browser GET/PUT/HEAD from the supplied origins while
deleting noncurrent object versions and unfinished multipart uploads after one day. Keep the
Backblaze daily caps and alerts configured in its dashboard. Probe `/health/live` from an
external monitor if the in-process cleanup jobs need to run while the Render Free service would
otherwise be idle; `/health` touches dependencies and is not the liveness endpoint.

## Verification

```bash
npm run typecheck
npm run lint:check
npm test
npm run build
```

Database integration tests use an isolated schema on `TEST_DATABASE_URL` and skip when it is unset.
The end-to-end suite boots the real Nest application with controlled test adapters and verifies
auth, onboarding, sharing, removed-route behavior, video CRUD, uploads, transcripts, and analytics.

## Operational notes

- Email verification and password reset use Better Auth and Resend in every environment. Configure
  `RESEND_API_KEY`, the verified sender domain, and `PUBLIC_ORIGIN`; reset links use the web app's
  `/api/auth` proxy. Verification codes and reset tokens are never written to application logs.
- Rate limits are in-process and assume the free deployment runs one API instance. Moving to more
  than one instance requires a shared limiter.
- Anonymous analytics use a stable httpOnly viewer cookie and a rotating salted IP hash; raw IPs
  are not stored.
- Scheduled cleanup runs in-process, so the API is deployed as a long-lived Node service rather
  than a serverless function.
- Maintenance mode is controlled only through the Upstash key named by `MAINTENANCE_REDIS_KEY`
  (`noom:maintenance` by default). Set it to `true` to block all API routes except `/health/*`
  and `/maintenance/*`; set it to `false` or delete it to restore service. Configure the API with
  the Upstash read-only REST token. Redis credentials and reads never reach the browser.

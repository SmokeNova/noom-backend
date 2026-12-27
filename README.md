# Noom API

The NestJS backend for [Noom](https://noom.maazimran.dev/), a Loom-style screen recorder I built
as a portfolio project. The web app lives in
[noom-frontend](https://github.com/SmokeNova/noom-frontend).

This service owns authentication, recording metadata, upload coordination, link sharing, AI
transcripts, view analytics, quotas and storage safeguards.

## Highlights

- **Multipart signed uploads.** The API hands out short-lived signed URLs, so video bytes go
  straight to S3-compatible storage (Backblaze B2) and never through this server.
- **Storage governor.** A transactional reservation ledger keeps concurrent uploads under a global
  storage budget, with per-user quotas, a kill switch, and cleanup jobs for abandoned uploads and
  deleted media.
- **AI transcripts.** Transcripts, chapters, summaries and title suggestions from Google Gemini,
  or from a self-hosted AI gateway that fails over between providers. The feature turns itself off
  cleanly when neither is configured.
- **Private by default.** The API sits behind the frontend's proxy and rejects requests without
  the shared secret. Private and missing recordings return identical responses.
- **Privacy-aware analytics.** View counts use a salted, rotating IP hash; raw IPs are never stored.
- **Operational features.** In-process rate limiting, a Redis-backed maintenance switch, liveness
  and readiness checks, and Sentry with request data scrubbed.

## Tech stack

| Area      | Choice                                                     |
| --------- | ---------------------------------------------------------- |
| Framework | NestJS 11 on Express 5, TypeScript                         |
| Data      | PostgreSQL (Neon), Drizzle ORM with committed migrations   |
| Auth      | Better Auth, email and password, Argon2id                  |
| Storage   | S3-compatible object storage (Backblaze B2), AWS SDK v3    |
| AI        | Google Gemini, or an OpenAI-compatible AI gateway          |
| Infra     | Render (Blueprint in `render.yaml`), Upstash Redis, Resend |
| Quality   | Vitest, Supertest e2e, real-Postgres integration tests, CI |

## Project structure

```
src/
  auth/          Better Auth setup and session guards
  videos/        recording CRUD and visibility
  upload/        multipart signed-URL flow
  storage/       S3 client and object lifecycle
  governor/      global storage budget and quotas
  transcripts/   transcript jobs
  ai/            Gemini and AI gateway providers
  sharing/       public link access
  views/         analytics
  jobs/          scheduled cleanup
  maintenance/   maintenance switch
  health/        liveness and readiness
```

## Running locally

Requires Node.js 22 and a Postgres database.

```bash
npm ci
cp .env.example .env
npm run db:migrate
npm run start:dev
```

Every variable is documented in `.env.example`. The API runs on port 4000 by default.

```bash
npm run typecheck
npm run lint:check
npm test
```

The suite has more than 550 tests. Integration tests run against `TEST_DATABASE_URL` and are
skipped when it is unset.

## Deployment

The service runs on Render from the Blueprint in [`render.yaml`](render.yaml). On every push to
`main`, GitHub Actions runs the tests and build, then triggers a Render deploy for that exact
commit, so nothing reaches production without passing CI.

API surfaces, quotas, migrations, the release process and operational notes are in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## License

Source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE). You may read, run and
modify the code for non-commercial purposes. Commercial use is not permitted.

Noom is a portfolio project and is not affiliated with Loom.

## Contact

Built by **Maaz Imran**. [Portfolio](https://maazimran.dev) · [LinkedIn](https://www.linkedin.com/in/maaz-imran-b15897323/)

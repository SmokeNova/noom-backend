# Noom API

NestJS backend for **Noom**, a Loom-style async video messaging app. Record a screen capture in
the browser, get a shareable link, collect timestamped comments.

The frontend lives in a separate repository (`noom-frontend`, Next.js 16). The full product and
architecture spec is `IMPLEMENTATION_PLAN.md`, one directory up — section numbers referenced
throughout this repo (`§2.6.4`, `§14.1`, …) point there.

**Status: Phases 0–8 complete.** Config, database schema, auth, object storage, rate limiting and
the cross-cutting layer are in place and tested; sign-up creates a `user_profile` row and `GET /me`
answers with the user, their onboarding state and their quota usage; **recordings upload** — draft
creation, multipart upload straight from the browser to B2, `HeadObject` verification, the owner's
library, and the [storage governor](#the-storage-governor) that keeps all of it inside a free tier;
a shared link **plays, is access-controlled, and collects comments and views** —
[`VideoAccessGuard`](#videoaccessguard--the-one-place-access-is-decided), per-recipient invite
links, password protection, timestamped threads with reactions, and owner analytics; and the
library is now **organised and searchable** — a folder tree, server-side sort, keyset pagination
and full-text search — with **[AI transcripts](#transcripts-chapters-and-summaries)**: one
Gemini call turns a recording's audio into a transcript, chapters, a summary and a suggested
title. The hardening pass added **[profile pictures](#profile-pictures)** and the display-name
route behind the web app's Account card, and fixed a Sentry integration that had never reported
anything — see [Roadmap](#roadmap).

> **The AI provider is Gemini, called from this server — not Puter.js in the browser.**
> `IMPLEMENTATION_PLAN.md` §12 specified Puter.js, which was reversed on 2026-08-05; the plan's
> section numbers are still the right reference for everything else. See
> [Deliberate deviations](#deliberate-deviations-from-the-plan).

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
| Rate limiting  | In-process sliding window (no Redis — see §14.2)                         |
| AI             | **Google Gemini** — one `generateContent` call over `fetch`, no SDK      |
| Errors         | Sentry                                                                   |
| Tests          | Vitest + Supertest                                                       |
| Hosting        | **Render** free web service — one long-lived Node process                |

Everything runs on free tiers, with no purchased domain.

---

## Architecture in five points

**1. The browser never talks to this API directly.** It calls the Next.js app, which proxies
`/api/*` here server-to-server. That is not a stylistic choice: the web app is on `vercel.app` and
this API is on `onrender.com`, two entirely different sites, so a session cookie set by this host
would be third-party — blocked outright by Safari and on its way out everywhere else. Collapsing
to one origin makes the cookie host-only and first-party in every browser (§2.4.2).

Consequences visible in this repo: CORS is disabled (`origin: false`), a `ProxyGuard` rejects
anything missing `x-proxy-secret`, and `X-Robots-Tag: noindex` is set on every response.

**2. Video bytes never transit this API.** The browser uploads directly to B2 through presigned
multipart URLs and streams playback from presigned GETs. Every request here is a short metadata
operation — which is what lets the whole thing run inside a 512 MB / 0.1 CPU free instance, and
what makes it free at all.

There is exactly one media body that does reach this process, and it is deliberate: `POST
/videos/:id/transcript` carries **extracted audio**, capped at 4 MB (§[Transcripts](#transcripts-chapters-and-summaries)).
A five-minute recording is ~95 MB of video and ~1.2 MB of 32 kbps mono Opus, so the exception is
three orders of magnitude smaller than the rule. The alternative — having the server pull the video
back out of B2 and demux it — would put both the bytes _and_ the CPU here, which is the thing this
point exists to prevent.

**3. Storage is governed by us, not by the provider.** The free tier is 10 GB; we budget 8 GiB and
keep a global byte ledger with a reservation-based admission gate, so N concurrent uploads cannot
each see "there's room" and all pass. Built, tested against a real Postgres, and described in
[The storage governor](#the-storage-governor) (§2.6.4).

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

**Every account gets a `user_profile` row.** A Better Auth `databaseHooks.user.create.after` hook
writes it (`src/auth/auth.config.ts`), and it is where the app-owned columns live — display name,
what onboarding collected, and the denormalized quota counters — kept out of Better Auth's `user`
table so an upgrade cannot collide with them (§5.2).

The hook runs _after_ the `user` row is committed rather than inside its transaction, so a failure
there would otherwise leave an account that can sign in and then 500 on every request. It logs and
swallows instead, and the read path recreates a missing row (`users/user-profile.repository.ts`).
Rethrowing would be the worse outcome: sign-up would return an error for an address that is now
taken, so trying again fails as a duplicate and the user is stuck.

**Everything about the signed-in user is under `/me`**, and the web app leans on all of it:

| Route                        | Does                                                                                                                                                                                          |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /me`                    | The signed-in user, their profile, `onboarding.completed`, quota usage, and `uploadsEnabled`. One round trip, because the Next.js layouts call it on every server render of a protected route |
| `POST /me/onboarding`        | Stores what the three onboarding steps collected and stamps `onboarding_completed_at`. Answers with the same body as `GET /me`                                                                |
| `PATCH /me/preferences`      | The Settings toggles — `transcriptsEnabled`, `defaultVisibility`. Only the fields that were sent are written                                                                                  |
| `PATCH /me/profile`          | The display name. **No `email`** — the schema is `.strict()`, so sending one is a 400 rather than a silent no-op                                                                              |
| `POST /me/avatar/upload-url` | A presigned PUT for a profile picture, and nothing else. See [Profile pictures](#profile-pictures)                                                                                            |
| `PUT /me/avatar`             | Adopts an uploaded object after `HeadObject`, and deletes the one it replaces                                                                                                                 |
| `DELETE /me/avatar`          | Back to initials                                                                                                                                                                              |

Every write answers with the same body as `GET /me`, so the Settings page re-renders from the
server's view of the row rather than from what it just sent — the difference between a toggle that
is on and one that looks on.

**There is no route that changes an email address, and that is a decision rather than a gap.**
Changing one is a verification flow, and with no domain there is nothing to send the message that
proves the new address belongs to whoever typed it (§7.2.1). Accepting the change without it would
let anyone rewrite their account to somebody else's address, which is worse than not offering it.

`onboarding.completed` is the field that stops a returning user being asked the same three
questions after every sign-in. It is a **timestamp** in the database rather than a boolean —
strictly more information for the same eight bytes — and it is stamped once: re-running the flow
updates the answers without rewriting the date.

**Auth writes are rate limited to 10 per 10 minutes per IP** (§14.2), on a `@Post` handler
declared above the `@All` catch-all in `AuthController`. Reads are not: `get-session` is a cookie
lookup, while `sign-in/email` is both an online guessing target and the one endpoint that spends
19 MiB of a 512 MB instance per attempt, so the limiter is a memory control there as much as an
anti-guessing one. The e2e suite asserts the split, because reversing the two declarations would
leave auth working with the limit silently gone.

**Not enabled, because there is no way to send email:** address verification and password reset.
Without a domain there is no transactional mail provider, so a verification link would never
arrive and "forgot password" would dead-end. Adding a provider (Resend, Postmark, SES) is the
single change that turns both on. Until then the web app should not show a "forgot password?"
link.

### Recording → uploaded, route by route

The browser finalizes the recording locally, then walks this sequence. Video bytes never touch
this process; every call below is a short metadata operation that decides whether — and to exactly
where — the browser is allowed to write.

```
POST /videos                        declare {title, durationMs, sizeBytes, mimeType, …}
                                    → per-user quota, FOR UPDATE on user_profile
                                    → { id, slug, status: 'draft' }

POST /videos/:id/upload/init        → global admission gate, reservation taken
                                    → CreateMultipartUpload
                                    → { partSize: 8 MiB, partCount, partUrlTtlSec }

POST /videos/:id/upload/part-urls   { partNumbers: [1..n] }
                                    → refuses n > partCount, and > 3 mints per part
                                    → [{ partNumber, url, contentLength }]

     ── browser PUTs each slice straight at B2, collects ETags ──

POST /videos/:id/thumbnail-url      → one presigned PUT for the poster frame
POST /videos/:id/upload/complete    { parts: [{partNumber, etag}], hasThumbnail }
                                    → CompleteMultipartUpload, then HeadObject
                                    → ledger written from the VERIFIED size
                                    → status: 'ready'

POST /videos/:id/upload/abort       → aborts the multipart upload, releases the
                                      reservation, hands the quota slot back
```

Two status codes carry meaning and the web app branches on both: **507 `storage_full`** (the global
budget would be exceeded) and **503 `storage_paused`** (the kill switch is off). Both are refused
at `upload/init` — before a single byte leaves the browser, not after a five-minute take.

### The storage governor

The control that makes this project free rather than cheap (§2.6.4). It rests on one property of
the architecture: **the bucket is private and the only writer is a presigned URL this process
mints**, so refusing to mint is not advice to a client, it is the absence of the capability.

| Layer                        | Where                            | What it bounds                                                                                                         |
| ---------------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Global ledger + reservations | `upload/init`, `FOR UPDATE`      | Ten users cannot collectively fill the tier; N concurrent inits cannot all pass                                        |
| Part-count ceiling           | `upload/part-urls`               | Never more than `ceil(size / 8 MiB)` part numbers, ever, per video                                                     |
| **Signed `Content-Length`**  | `upload/part-urls`               | Each URL accepts _exactly_ the bytes it was sized for                                                                  |
| Mint budget                  | `upload_reservations.part_mints` | Retries are legitimate; three per part, then no more                                                                   |
| `HeadObject` at complete     | `upload/complete`                | The ledger is written from the bucket's number, never the client's                                                     |
| Sweeper (6-hourly)           | `jobs/storage-sweeper.job.ts`    | Expired reservations released, abandoned multipart uploads aborted, deleted objects purged                             |
| Reconcile (6-hourly)         | `jobs/storage-reconcile.job.ts`  | Ledger rebuilt from rows, then checked against the bucket's real size — and trips the switch on the bucket's authority |

**The signed `Content-Length` row is new, and it closes §2.6.3's open question.** The plan had to
assume a client could push a full 8 MiB part where less was declared, capping overshoot at "one
part per video" rather than zero, because S3 famously does not enforce a presigned `Content-Length`
and nobody had checked whether B2 does. It does: verified 2026-08-03 against the live bucket, a
body one byte over answers `403 SignatureDoesNotMatch`, and so does one byte under. So each part
URL is signed to `partSizeFor(declaredSize, partNumber)` and the per-video ceiling is now exact.
`s3-storage.provider.spec.ts` pins both halves — the `ContentLength` input and the
`signableHeaders` entry — because dropping either silently reverts the guarantee while leaving the
URL working.

To watch it refuse an upload, set `GLOBAL_STORAGE_BUDGET_BYTES` to a few MB and record: `init`
answers 507 and nothing is uploaded. `POST /system/storage/uploads {"enabled": false}` does the
same thing by hand for whoever is listed in `ADMIN_USER_IDS`.

### Errors say which field, and why

`AllExceptionsFilter` maps everything to `{ statusCode, error, message, requestId }`, and adds
`details` when — and only when — a **4xx** carried a zod issue list:

```jsonc
{
  "statusCode": 400,
  "error": "zod_validation",
  "message": "title: Too small: expected string to have >=1 characters; Unrecognized key: \"nope\"",
  "details": [
    { "path": "title", "code": "too_small", "message": "Too small: expected …" },
    { "path": "", "code": "unrecognized_keys", "message": "Unrecognized key: \"nope\"" },
  ],
}
```

`nestjs-zod` throws a `ZodValidationException` whose response is `{ message: 'Validation failed',
errors: ZodIssue[] }`, and this filter used to keep the first half and drop the second — so every
rejected body in the whole API came back as the same four words. That cost a real afternoon: a
`folderId` the deployed schema did not yet know about was refused as an unrecognised key, and the
response was indistinguishable from a bad uuid, a missing title, or a duration over the cap.

Three rules the shape follows:

- **`path` is dotted, and empty means the body.** `parts[0].etag` addresses a field the way a caller
  would write it; an unrecognised key belongs to no field, so it lands on `''`.
- **Never the rejected value.** `code` and `message` come from our own schemas. Echoing input back
  is how a validation error on a password field ends up in a log.
- **4xx only.** A `ZodSerializationException` is a 500 — _our_ response failed _our_ own schema —
  and the shape of an internal DTO is not something a caller is owed (§15.1).

`message` names the first three issues and counts the rest; `details` always has all of them, so a
form can put each one against its own field. The web app surfaces it as `ApiError.details`.

### `VideoAccessGuard` — the one place access is decided

§9.4 calls this the single most security-sensitive piece of code in the project, and the shape of
this module follows from taking that literally: the truth table is a **pure function**
(`sharing/access-result.ts`), the guard is the only thing that calls it, and every slug-addressed
route in the codebase wears the guard. Comments and views contain no access logic at all — they
receive the row and the role the guard already resolved.

```
                    deleted or not `ready`  ─────────────────► 404
              you are the owner  ──────────────────────────────► ALLOW owner
  private ────────────────────────────────────────────────────► 404
  restricted ── no session ────────────────────────────────────► 401  (sign in)
             └─ session, no claimed grant ────────────────────► 404
  link ──────── past `expiresAt` ─────────────────────────────► 410
             └─ password set, no valid cookie ────────────────► 403  password_required
                                                               ► ALLOW commenter | viewer
```

Three things worth knowing before touching it:

- **`private`, "no grant" and "no such slug" are the same 404, byte for byte.** A 403 confirms the
  video exists, which turns a watch URL into an oracle for enumerating other people's libraries.
- **Expiry is checked _after_ the visibility denials, which is a deliberate reordering of §9.4's
  pseudocode.** As written, an expired `private` video answers `expired` while a live one answers
  `not_found` — and the difference confirms the slug is real to someone who is not allowed to know.
  Every allow/deny outcome is otherwise identical; only the leak is gone.
- **The password cookie is an HMAC of `videoId + passwordVersion`, never the password.** Setting,
  changing _or clearing_ a password bumps the version, which revokes every cookie already handed
  out — clearing has to bump it too, or "remove the password" would leave yesterday's cookie as a
  perfectly good key.

### Email invites, without email

§9.3 originally resolved a share grant against the recipient's email address on sign-in, and
carried its own 2026-08-01 amendment saying that must not ship: with verification switched off
(§7.2.1), `user.email` is self-asserted, so anyone could register `someone-else@company.com` and
claim every grant issued to it. The amendment named two unblocks and said Phase 4 had to pick one.

**We picked per-recipient invite tokens.** A grant is minted with 22 characters of the same
randomness a slug uses, delivered by the owner over whatever channel they like, and **bound to the
first signed-in account that opens it**. Access is then decided by `user_id`, never by `email` —
the address survives only as a label on the owner's access list, so an unverified one grants
nothing. The other option, a transactional email provider, needs a domain this project does not
have.

The redemption happens **server-side, in the render that is about to decide access** (the web app's
`/v/[slug]`), and the ordering is the whole feature: the first visit is precisely the visit where
the viewer holds no grant, so anything that claimed the token after the page had rendered could
never work for the case it exists for.

`POST /videos/:id/access` is idempotent per address — asking twice for the same person hands back
the same link, because two live tokens for one recipient is two things to revoke and one of them
gets forgotten.

### Comments and views

| Route                             | Notes                                                                                      |
| --------------------------------- | ------------------------------------------------------------------------------------------ |
| `GET/POST /watch/:slug/comments`  | Polled at 15 s (§10.4). Two levels only; a reply to a reply is a 400                       |
| `PATCH/DELETE .../comments/:id`   | Author edits for 15 minutes; author **or** the video's owner deletes                       |
| `PUT/DELETE .../reactions/:emoji` | Six emoji, whitelisted server-side. Idempotent via the composite primary key               |
| `POST /watch/:slug/views`         | Opens a session. Answers `{ viewSessionId: null }` for the owner — their views never count |
| `POST /views/:id/heartbeat`       | Every 15 s, and once more via `sendBeacon` on unload. Moves counters with `GREATEST` only  |
| `GET /videos/:id/analytics`       | Owner only: plays, unique viewers, mean watch-through, named viewers, a retention curve    |
| `GET /watch/:slug/download`       | A URL that saves rather than plays. 403 `download_not_allowed` unless the owner allowed it |

**`/download` exists because `<a download>` is a lie cross-origin.** The watch page used to point
its Download button at `playbackUrl` with a `download` attribute, and the attribute is ignored for
a cross-origin href — so the browser followed the link and the viewer ended up on the Backblaze
host with their video playing and a bucket URL in the address bar. Making it save requires
`Content-Disposition: attachment` on the _response_, and the only way to get that onto an object
we never serve is to sign it into the presigned URL (`response-content-disposition`, honoured by
B2 — checked against the live bucket on 2026-08-05, returning the header verbatim on a ranged GET).

The filename is built by `downloadFilename` rather than inline, because it ends up inside a signed
header and the input is a title someone typed: a `"` would close the header's quoted string, a `/`
or a leading `.` is a path, and a control character truncates the header. Non-ASCII titles survive
intact — `signDownloadUrl` emits both RFC 6266 forms, an ASCII fallback and a percent-encoded
`filename*`. The owner can always download their own recording; `allowDownload` is about who else
may keep a copy, and a switch that locks out its own author would be a bug rather than a policy.

Two asymmetries in there are deliberate. **An owner may delete a comment but not edit one** —
deleting something from your own video is moderation, rewriting it under someone else's name and
avatar is not. And **a "view" is a row per viewer per day, not per play**: a page refreshed four
times is one person who watched, and counting it as four would make the library a measure of how
often somebody hit reload.

**No raw IP is ever stored.** View rows carry `sha256(ip + salt + today)`, which is enough to spot
one address opening fifty sessions and useless the day after.

### Profile pictures

> **`npm run db:migrate` first.** Migration `0009` is what renames `avatar_url` to `avatar_key` and
> adds `avatar_bytes`. Skip it and the symptom is not a missing feature — it is `GET /me` answering
> **500 for everyone**, because the select names a column that is not there, and `/me` is what every
> protected layout in the web app awaits. A green build and a green test suite say nothing about
> whether the database has the columns; this cost a debugging session on 2026-08-06.

One per account, replaced rather than accumulated, and the flow is the recording pipeline in
miniature: the API is asked _may I, and where_, answers with a presigned PUT, and the browser writes
straight to the bucket. Bytes never touch this process.

```
POST /me/avatar/upload-url   { contentType, sizeBytes }
                             → allow-list on the type, ≤ 2 MiB on the size
                             → a PUT signed to that EXACT Content-Length
                             → { key, url, expiresInSec, maxBytes }   nothing written

     ── browser PUTs the image straight at B2 ──

PUT /me/avatar               { key }
                             → isAvatarKeyFor(user, key)
                             → HeadObject, and the ledger takes THAT size
                             → row points at the new key, old object deleted
```

Four things are load-bearing:

- **`isAvatarKeyFor` is a security check, not tidiness.** The commit call takes a key back from the
  client, so without it a caller could name _any_ object in the bucket — somebody else's recording —
  and `GET /me` would hand them a presigned GET on it. The owner segment is compared as a string
  rather than interpolated into a regular expression, so a user id full of metacharacters matches
  itself and nothing else.
- **Keys are versioned, not fixed.** `avatars/<userId>.jpg` overwritten in place is tidier and
  wrong: the URL the browser holds is a presigned GET on that key, so every cache in between goes on
  serving yesterday's picture. A fresh uuid per upload makes a replacement a new URL, and the old
  object is deleted explicitly — which is what keeps "one per user" true of the bucket and not just
  of the row.
- **The row is repointed _before_ the old object is deleted.** A crash in between leaves an orphan
  the sweeper collects; the other order leaves an account whose avatar key names an object that is
  already gone. One costs 60 KB until a job runs, the other is a broken picture on every page.
- **Avatars are in the byte ledger, not beside it.** `user_profile.avatar_bytes` holds the
  `HeadObject` size and `rebuildFromRows` sums it alongside the video rows. Without that, every
  reconcile would report their combined total as drift between the ledger and the bucket —
  permanent, growing with the user count, and indistinguishable from the unaccounted bytes drift
  exists to detect (§2.6.4 step 5).

The column is **`avatar_key`**, not the `avatar_url` it replaced. A stored URL is either presigned —
and therefore wrong within hours — or public, which this bucket is not and must not become. The key
is the durable fact; `GET /me` signs it on the way out, exactly as the library does for a video's
thumbnail, and a signature that cannot be produced degrades to `null` rather than failing the
session check the whole app hangs off.

**Nothing here decodes an image**, which is why the size cap can be enforced without one. The
browser re-encodes to a 512 px square JPEG before uploading (~60 KB), and the constraints this side
are the ones a server can hold: an allow-list on `Content-Type`, a signed `Content-Length`, and a
`HeadObject` that the ledger — never the client's claim — is written from. The "at least 240 × 240"
rule is the web app's, checked at the file picker, because dimensions need a decoder and a decoder
in a 512 MB process is exactly what point 2 of the architecture exists to prevent.

An upload that is never committed leaves an object nothing references — invisible to every query
here, and billed. `storage-sweeper.job.ts` grew the one sweep that starts from the **bucket** rather
than the database for it, over the `avatars/` prefix, touching nothing younger than a day so a live
upload can never be caught by it.

### Folders and the library query

| Route                 | Notes                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------- |
| `GET /folders`        | The caller's whole tree, nested, each node carrying its own `videoCount`              |
| `POST /videos`        | Takes an optional `folderId`, so a recording is created already filed — see below     |
| `POST /folders`       | 409 `folder_limit` past 20, 409 `folder_depth` past 3 levels, 409 `folder_name_taken` |
| `PATCH /folders/:id`  | Rename and/or move. 409 `folder_cycle` if the new parent is inside the subtree        |
| `DELETE /folders/:id` | `?strategy=move-to-root` (default) or `?strategy=delete-contents`                     |

**Every folder operation reads the caller's entire folder list first**, then does the arithmetic in
memory (`folder-tree.ts`, a pure module with no database in it — the same split as
`sharing/access-result.ts`). That looks wasteful and is not: the cap is 20 rows, and Neon bills
wall-clock time the compute is awake rather than statements, so one round trip that reads 20 rows
costs exactly what a recursive CTE costs and is testable without a database.

Two invariants are enforced in Postgres rather than in the service, because a check-then-insert
loses a race:

- **`folders_unique_root_name_idx`**, a _partial_ unique index on `(owner_id, name) WHERE parent_id
IS NULL`. A plain unique constraint over `(owner_id, parent_id, name)` does not constrain root
  folders at all, since `NULL` is never equal to `NULL`.
- The unique violation surfaces through **Drizzle's wrapper**, not as itself. Drizzle re-throws a
  failed statement as `DrizzleQueryError` with the driver's error — the one carrying `code:
'23505'` — as its `cause`. Checking only the top-level object finds nothing and turns every
  duplicate name into a 500, which is what happened the first time this ran against a real database.

**`POST /videos` takes a `folderId` too**, so the web app's save screen can file a recording as it
creates it rather than saving and then `PATCH`ing. Same optional uuid, same `null`-means-top-level,
and — the part that matters — the same `assertOwnedFolder` check the `PATCH` uses. Without the
`ownerId` in that predicate this route would file the caller's recording into somebody else's
folder and confirm the id was real by answering 201, which is the IDOR §13.1 warns about arriving
on a second route. The check runs **before** the transaction: a destination the caller does not own
costs one indexed lookup, and taking `SELECT … FOR UPDATE` on the profile row first would hold a
write lock for the length of it to refuse a request that was never going to succeed.

`DELETE` with `delete-contents` soft-deletes the videos **through `VideosService`**, never with a
direct `UPDATE`. The quota slot and the global byte ledger are settled there, and a delete that
skipped it would leak reserved bytes that nothing ever returns.

`GET /videos` grew the rest of §13.2 in the same change: `folderId` (with `root` meaning _unfiled_,
a value rather than an absence), `sort` over four orderings, `hasTranscript`, and `q` — which is an
`ILIKE` on the title **OR** `websearch_to_tsquery` against `transcripts.search_vector`, so searching
finds a word that was only ever spoken. Paging is keyset, not offset: the cursor is a base64url
`value|id` pair compared as a row value, because sorting by anything other than a unique column
needs `id` as a tiebreak or the same row can appear on two pages. A cursor that does not decode is
treated as **no cursor** (first page) rather than a 400 — a stale link should be a starting point,
not a dead end.

### Transcripts, chapters and summaries

| Route                           | Notes                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------ |
| `POST /videos/:id/transcript`   | Body is **raw audio bytes**, ≤ 4 MB. Answers **202** and generates in the background |
| `GET /videos/:id/transcript`    | Owner's read — segments, chapters, language                                          |
| `DELETE /videos/:id/transcript` | Removes the transcript and resets the video's transcript state                       |
| `POST /videos/:id/ai-metadata`  | Applies or dismisses the suggested title                                             |
| `GET /watch/:slug/transcript`   | Viewer's read, behind `VideoAccessGuard` — the same guard as everything else         |
| `PATCH /me/preferences`         | `transcriptsEnabled` — the user's half of the flag                                   |

**One model call, not two.** §12.2 had a speech-to-text pass followed by a chat pass over its
output. Gemini is multimodal, so the audio goes in once and a transcript, chapters, a summary and a
title come back together, shaped by a `responseSchema`. That halves free-tier request usage, removes
the "transcript landed, chapters didn't" half-failure, and lets the model hear tone when it decides
where a chapter starts.

**Generation is server-side and asynchronous.** The browser extracts the audio (mediabunny, video
track discarded, re-encoded to 32 kbps mono 16 kHz Opus) and POSTs it; the service validates,
writes `transcript_status = 'generating'`, returns 202 and calls Gemini on a detached promise. It
cannot block: the web app's proxy gives up at 15 s and a transcription takes longer than that.
The client polls `GET /videos/:id` — the status is on the video row.

**Ten transcripts per account, and the allowance is never refunded.**
`user_profile.transcript_count` is a monotonic counter rather than a `count(*)` over `transcripts`,
because it rations something different from every other quota here. `videoCount` rations _stored
bytes_, which a delete genuinely returns. A transcript rations a **model call already made** — the
free tier is denominated in requests per day, the request was spent when the audio went out, and
deleting the row does not un-call the API. A `count(*)` would refund on delete and make the cap
bypassable by delete-then-regenerate.

The counter is incremented **on success, in the same transaction as the transcript** — charging at
`start()` would bill for a `provider_error` the caller got nothing from. The check and the
increment are not atomic with each other, so two runs starting at nine can both land: an overrun
bounded by `MAX_CONCURRENT_TRANSCRIPTIONS`, worth one extra request, erring toward the user.
`start()` refuses with `403 transcript_quota_exceeded` before parsing anything, and `GET /me`
carries `usage.transcriptCount` / `usage.maxTranscripts` so the web app can meter it.

**Which model wrote a transcript is stored and never returned.** `transcripts.model` is written on
every row — it is what makes a provider change or a bad batch traceable — but it is absent from
`TranscriptResponse`. No caller has a decision that turns on it, and a name in a response is a name
that gets rendered in a corner of the UI and eventually branched on. `transcript.response.spec.ts`
asserts the string never leaves.

**A crashed generation is derived at read time, not repaired by a job.** `transcript_started_at`
plus a 10-minute ceiling means a `generating` row from a process that died reads as `failed`
(`transcripts/transcript.response.ts`). A scheduled repair job would have to run more often than
6-hourly to be useful, and 6-hourly is the floor Neon's CU-hour budget imposes.

**Two flags, and they mean different things.** `aiEnabled` is the _deployment_: `GENAI_API_KEY` is
optional, and without it every AI route answers `ai_disabled` and the web app hides the feature
entirely. `user_profile.transcripts_enabled` is the _user_, asked during onboarding and changeable
in settings; it decides whether a new recording is transcribed automatically. A user who has turned
the preference off can still transcribe one recording by hand — the preference is a default, not a
permission.

Everything the model returns is validated and clamped before it is stored (`ai/transcript.schema.ts`):
timestamps into `0..duration`, ≤ 5000 segments, ≤ 20 chapters, ≤ 200 KB of text truncated on a word
boundary, duplicate chapter starts dropped. §13.4 wrote those caps against a _client_ that could
forge a transcript; moving generation to the server removed the forgery problem and left the
"an LLM will eventually return something absurd" problem, which is the half worth keeping.
An empty transcript is a **failure with the code `no_speech`**, not an empty success — a recording
with no speech in it should say so rather than render as a blank panel.

### Deliberate deviations from the plan

| Plan says                                            | We do                                                     | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cloudflare R2                                        | **Backblaze B2**                                          | R2 requires a card on file and has no spend cap — crossing 10 GB bills you. B2 needs no card and enforces **daily dollar caps**, returning `403 cap_exceeded` instead of a charge. Same 10 GB free storage. The cost: egress is 3× stored bytes/month (~24 GB at our budget) rather than unlimited (§2.7).                                                                                                                                                                                    |
| Drizzle `neon-http` driver                           | **`pg` (node-postgres)**                                  | The storage governor's admission gate needs a real interactive transaction (`SELECT … FOR UPDATE` on `app_state`, then conditional writes). `neon-http` is one statement per round trip and cannot express that. Point `DATABASE_URL` at Neon's **pooled** endpoint.                                                                                                                                                                                                                          |
| Nightly reconcile via Cloudflare GraphQL Analytics   | **`ListObjectsV2` sum** (`StorageProvider.bucketUsage()`) | B2 has no equivalent analytics API. Summing object sizes is provider-agnostic, needs no extra credential, and costs one Class C transaction per 1000 objects.                                                                                                                                                                                                                                                                                                                                 |
| pnpm monorepo with `packages/db` + `packages/shared` | **Two standalone repos**                                  | Frontend and backend are separate repositories here. Shared constants (`QUOTAS`, `RECORDING`) live in `src/common/constants/` and are mirrored on the frontend; that duplication is the price of the split, and `quotas.spec.ts` asserts the arithmetic so a drift shows up as a failing test.                                                                                                                                                                                                |
| `@better-auth/cli generate` for the auth tables      | **A parity test** (`src/db/schema/auth.spec.ts`)          | The CLI loads a module-level `auth` export; ours is a `createAuth(db, env)` factory. The test compares our Drizzle tables against Better Auth's own `getAuthTables()` on every CI run, which beats remembering to re-run a generator after an upgrade.                                                                                                                                                                                                                                        |
| Google OAuth sign-in                                 | **Email + password only**                                 | Requirements changed. Removes the Google Cloud project, the consent screen, the redirect-URI registration and the account-linking attack surface entirely; adds the obligation to store passwords correctly, which `src/auth/password.ts` discharges with Argon2id.                                                                                                                                                                                                                           |
| Class-validator `ValidationPipe` alongside Zod       | **Zod only**                                              | Running both breaks `createZodDto` classes — `ValidationPipe` sees no decorator metadata and, with `whitelist: true`, strips every property. Use `.strict()` on request schemas for the same effect.                                                                                                                                                                                                                                                                                          |
| Vercel serverless function for the API               | **Render free web service**                               | Requirements changed. A long-lived process removes the serverless workarounds (module-scope caching, `max: 1` pool, no background work, a 10 s function ceiling) in exchange for one that is easy to fix: the free instance sleeps after 15 idle minutes, so an external pinger keeps it awake (§2.3).                                                                                                                                                                                        |
| §16's `/videos/:slug` for the viewer surface         | **`/watch/:slug`**                                        | The owner's routes are `/videos/:id` behind a `ParseUUIDPipe`, and Nest matches the first pattern that fits — `/videos/<slug>` matches `videos/:id`, the pipe rejects it, and no later declaration is tried. Sharing one segment would mean dropping the pipe and dispatching on the shape of the string, putting the owner's read and a stranger's read behind one clever branch. A separate prefix also puts `VideoAccessGuard` on a whole controller instead of on individual handlers.    |
| §16's `/comments/:id` for edit, delete and reactions | **All comment routes under `/watch/:slug/comments`**      | A bare `/comments/:id` carries no video in its path, so each handler would have to load the comment, find its video and re-run §9.4 by hand — four more places for the truth table to drift. With the slug in the route the guard runs first, every time, and every lookup is scoped to the video it let the caller in to.                                                                                                                                                                    |
| §9.3's email-addressed access grants                 | **Per-recipient invite tokens**                           | The plan's own 2026-08-01 amendment blocked the original design and named two unblocks. Email verification needs a domain; a token needs nothing, and is a stronger credential than an address we cannot verify. See [Email invites, without email](#email-invites-without-email).                                                                                                                                                                                                            |
| §9.4's expiry check before the visibility switch     | **After it**                                              | As written, an expired `private` video answers `expired` where a live one answers `not_found`, and the difference confirms the slug exists to someone the plan's own next paragraph says must learn nothing. Same allow/deny outcomes, one less oracle.                                                                                                                                                                                                                                       |
| §12's Puter.js, running the model in the user's tab  | **Gemini, called from this server**                       | Requirements changed (2026-08-05). Puter.js billed the _user's_ AI credits, which is why the plan put generation in the browser — and that forced a second sign-in, made "only while the tab is open" a correctness constraint, and meant a transcript arrived as a client-supplied POST body anyone could forge. With our own key the API key must not reach the browser, so generation has to be here; the second sign-in, the open-tab requirement and the forgery surface all go with it. |
| §12.2's two model calls (speech2txt, then chat)      | **One multimodal `generateContent`**                      | Gemini takes the audio directly and returns transcript, chapters, summary and title against a `responseSchema`. Halves free-tier request usage, removes a half-failure state, and lets the model hear tone when choosing chapter boundaries.                                                                                                                                                                                                                                                  |
| An SDK for the AI provider                           | **`fetch` against the REST endpoint**                     | One POST, one JSON body, ~40 lines including error mapping — against a dependency that pulls in auth flows, streaming helpers and a release cadence this project does not need. Same reasoning that kept Redis out. The key travels in `x-goog-api-key`, never in the query string, so it stays out of logs and proxy traces.                                                                                                                                                                 |
| §12.2's `POST /transcript` taking a JSON transcript  | **The same route takes raw audio bytes and answers 202**  | The plan's browser-extracted audio survives the provider change unchanged — but with generation on this side, what crosses the wire is the _input_, not the result. Bytes rather than base64-in-JSON: 33% less over the wire, no JSON parser on a megabyte, and the raw parser's limit is set one byte above the cap so an oversized body still fails with this project's error shape. 202 because the proxy in front gives up at 15 s.                                                       |

---

## Layout

```
render.yaml                Render Blueprint — build/start commands, health check, env var names
drizzle/                   Generated SQL migrations + one hand-written migration
scripts/setup-bucket.ts    Applies bucket CORS + lifecycle rules (npm run storage:setup)
src/
├─ main.ts                 The entrypoint, everywhere — binds 0.0.0.0 on $PORT
├─ bootstrap.ts            Shared app factory (helmet, CORS, body parsers, middleware)
├─ instrument.ts           Sentry init — imported first, before anything else
├─ config/                 Zod env schema + global ConfigModule
├─ db/
│  ├─ schema/              Drizzle tables, one file per domain
│  └─ database.module.ts   Pool + Drizzle client providers
├─ auth/                   Better Auth instance, Argon2id hasher, controller, guards
├─ users/                  GET /me, onboarding, preferences, display name, profile pictures
├─ storage/                StorageProvider port + S3/B2 adapter + key builders
├─ governor/               The global byte ledger, admission gate and kill switch (§2.6.4)
├─ videos/                 Draft creation, the owner's library, keyset cursor, PATCH, soft delete
├─ folders/                The tree, its arithmetic (folder-tree.ts), quota and cycle rules
├─ upload/                 Multipart lifecycle — init, part-urls, complete, abort, thumbnail
├─ sharing/                VideoAccessGuard (§9.4), invite tokens, passwords, /watch/:slug
├─ comments/               Timestamped threads, one level of replies, six reactions
├─ views/                  View sessions, heartbeats, the owner's analytics
├─ ai/                     TranscriptionProvider port + Gemini adapter + output validation
├─ transcripts/            Audio in, 202 out; background generation, status, viewer's read
├─ jobs/                   @nestjs/schedule — the 6-hourly sweeper and the reconcile
├─ system/                 GET/POST /system/storage — operator view and manual kill switch
├─ ratelimit/              in-process sliding window, @RateLimit decorator, guard
├─ common/                 Exception filter, logging interceptor, ProxyGuard, ids, QUOTAS
└─ health/                 GET /health (real probes) + GET /health/live (no dependencies)
```

Every feature module the plan calls for exists, and Phase 8 hardened what was here rather than
adding to it — the two routes it did add (`PATCH /me/profile`, the avatar trio) live in modules
that were already there.

### Codebase map

`graphify-out/` holds a generated knowledge graph of this repo ([graphify](https://graphify.com/)) —
`GRAPH_REPORT.md` for a human-readable architecture overview, `graph.json` for the queryable graph.
It's committed so it's available on clone, and a git hook (`.husky/post-commit`) rebuilds it in the
background after every commit — no manual regeneration needed. Claude Code is instructed (see
`CLAUDE.md`) to query it instead of grepping the repo for architecture questions. To rebuild by hand:
`graphify update .` (requires `uv tool install graphifyy` — no API key, AST-only).

---

## Getting started

Requires **Node ≥ 22.12** — `better-auth` is ESM-only, and this project is CommonJS, so it relies
on Node's `require(esm)` support. Render's Node runtime satisfies this; pin it there with a
`NODE_VERSION` environment variable if the default ever drifts below 22.12.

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
curl http://localhost:4000/health        # readiness — really pings Postgres and B2
curl http://localhost:4000/health/live   # liveness — touches nothing
```

There are two health endpoints and the split is deliberate:

| Endpoint       | Probes        | Answers                                      | Who calls it                                     |
| -------------- | ------------- | -------------------------------------------- | ------------------------------------------------ |
| `/health`      | Postgres + B2 | 200, or **503** naming the probe that failed | Humans, dashboards, the status widget            |
| `/health/live` | Nothing       | 200 always, while the process is up          | The keep-alive pinger, and Render's health check |

`/health/live` must stay dependency-free. It is hit every 10 minutes forever, and a database query
there would hold Neon's compute awake around the clock — roughly 186 CU-hours against a 100
CU-hour monthly allowance. See "Keeping the free instance awake" under Deployment.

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

Six accounts, and only the first two are needed to boot. There is **no Google Cloud project to
create** — that went with OAuth, and Gemini keys come from AI Studio, which is a different thing —
and **no Redis account**, which went when rate limiting moved into the process (§14.2).

### 1. Neon — Postgres (required)

1. Create a project at [neon.tech](https://neon.tech) (free plan: 0.5 GB storage, **100 CU-hours
   per month**, compute suspends after 5 idle minutes).
2. Pick the region closest to where the API will run, and set Render's region to match — a
   mismatch adds a cross-continent round trip to every query.
3. Copy the **pooled** connection string — the host containing `-pooler`.
4. → `DATABASE_URL`

> The unpooled string also works but skips PgBouncer. Use the pooled one.

#### How the CU-hour budget actually works

**The 100 CU-hour allowance is the tightest budget in this project**, tighter than Render's 750
instance hours — so it is worth understanding exactly what spends it.

A CU-hour is `compute size × hours awake`. Not queries, not rows, not connections: **wall-clock
time the compute is running**. The free plan's floor is 0.25 CU, so 100 CU-hours buys roughly
**400 hours of awake compute per month** — about 13 hours a day against a 744-hour month. While
suspended it costs nothing.

The consequence that matters: **the billable unit is a 5-minute wake window, not a query.** A
compute that wakes stays up for the 5-minute idle timeout after the last query, and that idle time
is billed. So one lone query costs ~5 minutes ≈ 0.021 CU-hours whether it read one row or ten
thousand. The budget is therefore about **4,800 isolated wake-ups a month, ~160 a day** — and a
burst of fifty queries inside one 5-minute window costs exactly the same as one.

That inverts the usual intuition. Query volume is nearly free; **anything that touches the database
on a fixed short interval is what drains it**. Three consequences already baked into the code:

- the keep-alive pinger hits `/health/live` and never `/health` — a 10-minute ping on a
  dependency-aware check would hold the compute awake permanently, ~186 CU-hours a month, roughly
  double the allowance;
- the `pg` pool closes idle connections after 10 s, because an open socket resets the suspend timer;
- scheduled jobs (§15.3) are floored at 6-hourly rather than hourly. Hourly would be 24 wake-ups a
  day — ~15 CU-hours a month, 15% of the budget, spent on a job that usually finds nothing to do.

Autoscaling can reach 2 CU under load on the free plan, which burns the budget up to 8× faster.
Nothing here is heavy enough for that to be likely, but it is why the meter is worth a look rather
than a calculation.

> **Watch the actual number.** Neon's dashboard shows compute hours consumed this billing period.
> If you are past ~50 CU-hours by mid-month, something is polling that should not be. There is one
> known way to burn compute with no traffic at all: Neon's control plane periodically pings
> computes to check availability, and users have
> [reported](https://github.com/neondatabase/neon/discussions/12900) that keeping a compute from
> ever truly reaching zero. Measure rather than assume.

> **If Neon stops fitting, the exit is cheap.** Nothing in this codebase is Neon-specific — the
> `pg` driver and a `DATABASE_URL`, no `@neondatabase/serverless`, no branching — so switching is a
> connection-string change plus a `drizzle-kit` run. Supabase is the designated fallback: 500 MB
> and no compute metering at all, so this failure mode does not exist there. It is a fallback
> rather than the default because it trades a budget you can exhaust for a project that **pauses
> after 7 days with no queries and needs a manual restore from the dashboard** — and the keep-alive
> deliberately never touches Postgres, so a quiet week is a week with no database activity. Neon
> wakes itself; Supabase does not. Two options that look viable and are not: **Render's own free
> Postgres expires after 30 days**, and Aiven's free tier powers off on inactivity like Neon does.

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
   npm run storage:setup            # local development: PUBLIC_ORIGIN is enough
   ```

   That applies both bucket-level settings for you (see below).

#### When this has to be run, and whether you can do local now and production later

Yes — and that is the intended workflow.

The script allow-lists `PUBLIC_ORIGIN` **plus every origin passed as an argument**, and each run
**replaces** the whole configuration rather than appending to it, so the file is the source of
truth and re-running is always safe. So:

```bash
npm run storage:setup                                    # while developing (localhost:3000)
npm run storage:setup -- https://noom-web.vercel.app     # at deploy time — adds prod, keeps local
```

The second command keeps localhost working because `PUBLIC_ORIGIN` is still in the list; drop
localhost later by pointing `PUBLIC_ORIGIN` at production and re-running.

Timing, precisely:

- **Run it before you try to record.** Uploads go straight from the browser to the bucket, so a
  bucket with the console's default CORS fails at the first `PUT`.
- **CORS must be right before the first browser upload**, and it is origin-specific, so it gets
  re-run whenever an origin changes.
- **The lifecycle rule is not origin-specific and is worth setting now.** It only matters once
  uploads exist, but it is the rule that stops abandoned multipart parts accruing silently, and
  the moment you want it is before the first upload, not after the first surprise.

> A bucket created through the B2 console does not come configured for this. A default or
> hand-edited CORS rule typically allows only `GET`/`HEAD`, from whatever origin was typed, with no
> `ExposeHeaders` — which blocks uploads at the `PUT` and then again at `CompleteMultipartUpload`.
> Run the script rather than clicking through the console.
>
> **And the console's rules cannot simply be overwritten.** Rules created there are _B2-native_
> ones — their `allowedOperations` name `b2_download_file_by_name` rather than `s3_get` — and B2's
> S3 layer refuses to replace them: `PutBucketCors` answers _"The bucket contains B2 Native CORS
> rules. Please use B2 Native API instead"_, and no S3 call clears them. The script detects that
> message, empties the native rules through `b2_update_bucket` using the same application key, and
> retries. Nothing extra to provision — a B2 application key **is** the S3 credential pair.

#### What `storage:setup` configures, and why both parts matter

**CORS rules.** The browser uploads video parts _directly_ to B2 — that is what keeps a 150 MB
upload away from a 512 MB API instance. A cross-origin `PUT` is blocked unless the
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

### 3. Render — hosting (required to deploy; nothing to do for local development)

1. Sign up at [render.com](https://render.com). **No card needed** for the free tier.
2. **Blueprints → New Blueprint Instance**, pointed at this repository. `render.yaml` supplies the
   build and start commands, the region, and the health check path; you only fill in the secrets
   it marks `sync: false`.
3. Set `PUBLIC_ORIGIN` to the deployed web app's origin, not this service's.
4. Do **not** set `PORT` — Render injects it.

Free-tier facts worth knowing before you rely on it: 512 MB RAM, 0.1 CPU, one instance (no
scaling), no persistent disk, and **750 instance hours per workspace per month**. A 31-day month
is 744 hours, so a single always-on service fits with about six hours to spare — which means one
free service, and only one. A second one left running eats into the same pool and both get
suspended for the rest of the month.

### 4. A keep-alive pinger (required in production)

Render spins a free web service down after **15 minutes** without inbound traffic, and the next
request pays ~1 minute of spin-up. Pick any free scheduler and have it `GET`
`https://<your-api>.onrender.com/health/live` every **10 minutes**:

- **[cron-job.org](https://cron-job.org)** — free, intervals down to 1 minute, no card.
- **[UptimeRobot](https://uptimerobot.com)** — free, 5-minute intervals, and you get downtime
  alerts as a bonus.

Two options that look right and are not:

- **Render's own cron jobs** carry a $1/month minimum per cron service, so they are not free.
- **GitHub Actions `schedule`** is free but explicitly best-effort — runs are regularly delayed
  well past 15 minutes under load, and scheduled workflows are disabled automatically after 60
  days of repository inactivity. Both failure modes are silent.

This is not a nicety. The web app proxies to this API server-to-server, so a sleeping backend
does not show up as a slow page — the proxy's own request times out first and the user gets a 504. Point the monitor at `/health/live`, never `/health`, for the Neon reason above.

### 5. Google AI Studio — Gemini (optional, but transcripts need it)

1. Create a key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey). **No card
   needed** for the free tier.
2. → `GENAI_API_KEY`. Optionally `GENAI_MODEL` (default `gemini-3.6-flash`) and `GENAI_TIMEOUT_MS`
   (default 120000).

**Leaving it unset is a supported state, not a broken one.** `TranscriptionProvider.enabled` is
false, every AI route answers `503 ai_disabled`, `GET /me` reports `aiEnabled: false`, and the web
app hides the transcript panel, the settings section and the onboarding question. Nothing else
changes. That is what makes the whole AI feature a deployment-level flag rather than a build-time
one.

Free-tier notes that shaped the code:

- **Requests per day are the scarce resource**, not tokens — which is the arithmetic behind one
  multimodal call instead of §12.2's two. The `@RateLimit({ limit: 5, windowSec: 3600 })` on
  `POST /videos/:id/transcript` is scoped `user+resource`, so a user cannot burn the day's budget by
  retrying one video.
- **Audio is sent inline, base64 in the request body**, not through the Files API. The 5-minute
  recording cap means ~1.2 MB of Opus, comfortably under the inline ceiling, and the Files API would
  add an upload round trip plus a resource with a lifetime to manage.
- **Free-tier prompts may be used to improve Google's products.** That is a real property of the
  free tier and worth saying out loud before pointing this at anyone's recordings — it is also why
  the transcript preference is asked during onboarding rather than assumed.

> The key is read only by `src/ai/`, sent only in the `x-goog-api-key` header (never `?key=`, which
> lands in logs and proxy traces), and never returned by any route. The browser has no way to obtain
> it, which is the property Puter.js's client-side model did not have.

### 6. Sentry (optional)

Create a Node project → copy the DSN → `SENTRY_DSN`. Unset means the SDK no-ops.

### Secrets you generate yourself

```bash
openssl rand -base64 32   # BETTER_AUTH_SECRET
openssl rand -hex 24      # PROXY_SHARED_SECRET  (must match the web app)
openssl rand -hex 24      # IP_HASH_SALT
```

`PROXY_SHARED_SECRET` and `IP_HASH_SALT` are optional in development and **required** when
`NODE_ENV=production` — `validateEnv` refuses to boot without them.

`CRON_SECRET` is no longer needed. Scheduled jobs run in-process now that this is a long-lived
server (§15.3), so there is no endpoint for a secret to guard. The variable is still read, for the
day a job is deliberately moved back out of the process.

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

> **`ConfigModule` ignores `.env` when `NODE_ENV=test`, and that is load-bearing now.** The suite
> sets its own environment in `test/test-env.ts`, but `.env` used to be layered underneath it — so
> on a developer's machine `GENAI_API_KEY` was present, the provider reported itself enabled, and
> the transcript e2e test made a **real, billable** call to Gemini. `test-env.ts` sets the key to
> the empty string, which the schema treats as absent. `npm test` cannot reach the network.

The auth path was additionally verified by hand against real Neon and a running server: sign-up,
sign-in, session resolution from the cookie, wrong password (401), password under the minimum
(400), duplicate email (422), and a request bypassing the proxy (403). The row written to
`account.password` was inspected directly and is an Argon2id PHC string with the configured
parameters — no plaintext. An unknown email returns exactly the same 401 body as a wrong password,
so sign-in does not leak which addresses are registered.

The Phase 1 additions were verified the same way, against the same live Neon project: signing up
wrote a `user_profile` row with the name from the form, `GET /me` returned it with
`onboarding.completed: false`, `POST /me/onboarding` flipped it to `true` and persisted the
answers, a second `GET /me` agreed, a body with an unknown key was rejected 400, and `/me` without
a cookie was 401.

### The one suite that needs a real database

`src/governor/storage-governor.integration.spec.ts` covers what a fake cannot: N concurrent
`upload/init` calls against a budget with room for three must produce exactly three successes. It
**skips unless `TEST_DATABASE_URL` is set**, so `npm test` stays offline.

```bash
TEST_DATABASE_URL='postgres://…' npm test
```

§21 called for Testcontainers. It needs a Docker daemon, which neither the machine this was
written on nor the free CI has — and a suite that cannot run reads as coverage while asserting
nothing. So it points at any Postgres (the dev Neon project is fine) and isolates itself in a
throwaway schema that is dropped afterwards.

Two things that cost real time and are worth not rediscovering:

- **It connects to the _unpooled_ Neon host**, deriving it by stripping `-pooler`. Through
  PgBouncer in transaction mode a session-level `SET search_path` does not survive to the next
  transaction, so the governor's queries silently resolved against `public` and the suite ran
  against the real ledger. Passing `options=-c search_path=…` instead is refused outright by the
  pooler (`08P01 unsupported startup parameter`). Only the direct host does both. This is a
  harness problem, not an application one — the governor's `FOR UPDATE` reads are inside
  transactions, which transaction pooling keeps on one server connection start to finish.
- **Its raw setup queries are schema-qualified**, so that if `search_path` is ever wrong again the
  suite fails rather than truncating the real `videos` table.

### Phases 3–5, verified end to end

The whole viewer surface was driven against live Neon and the real B2 bucket, twice — once with
`curl` against the API, and once through the web app in headless Chromium:

- **A real recording, played back for real.** Recorded with Chromium's fake media devices, remuxed,
  uploaded in parts, then opened on `/v/:slug` in a fresh anonymous context: it played, `duration`
  came back finite (which is the remux holding), and a seek to 3 s landed there. That is §20's
  Phase 3 acceptance criterion.
- **The view was counted once and the owner's was not.** After that play the owner's analytics read
  one play, one unique viewer, one anonymous viewer, 46% mean watch-through — and a reload inside
  the dedupe window left it at one play.
- **Every §9.4 path, in a browser.** A link video open to anonymous visitors; a password on it
  turning that into a gate that refused a wrong password and accepted the right one; changing the
  password locking the same browser out again; clearing it letting them back in; an expiry
  answering 410 for a viewer while the owner still got in; `restricted` answering 401 to a signed-out
  visitor and a byte-identical 404 to a signed-in one with no grant; an invite link letting exactly
  one account in and answering 409 to the second; and the embed route refusing all of it.
- **Comments, both ways.** A viewer posted a timestamped comment, the owner saw it and replied, the
  reply nested one level, a reaction stuck, and an emoji off the whitelist was refused with a 400.

Zero console errors in any of it. The Playwright script is throwaway (Playwright is deliberately
not a dependency of either repo) — re-create it in a scratch directory rather than looking for it
here.

### Phases 6–7, verified end to end

**42 checks by `curl` against the running API, live Neon and the real Gemini key**: the folder tree
(create, nest to the depth cap, refuse the 21st, refuse a duplicate root name with a 409 rather
than a 500, refuse a move that would make a cycle, both delete strategies); the library query (all
four sorts, `folderId=root`, `hasTranscript`, cursor paging with no repeated and no skipped row);
and a **real transcript from real speech** — audio POSTed as bytes, 202, the row settling to
`ready`, chapters and a summary present, and `?q=` finding a word that appears **only** in the
transcript. `GET /watch/:slug/transcript` was checked against every §9.4 state, since it is one
more route behind the same guard.

Then the same ground through the web app in headless Chrome — 26 checks on the UI (the sidebar
tree, rename/move/delete dialogs, the sort and search controls, the settings switch persisting to
`user_profile`, the onboarding step, and the transcript panel's five states), plus 8 on the link no
other pass reaches: a **real `MediaRecorder` recording** made in-page, run through the browser's
audio extraction (Ogg/Opus, 23% of the recording's size), POSTed as a **binary body through the
Next.js proxy**, accepted 202 — and honestly reported as `no_speech`, because the recording was a
220 Hz tone. That failure is the useful one: it proves every hop ran, and it exercises the
permanent-failure UI (no retry button) that a happy path never would.

Two bugs came out of that run and are worth not reintroducing:

- **The `pg` pool's `connectionTimeoutMillis` was shorter than a Neon cold start** (10 s against a
  measured ~27 s), so the pool abandoned the wake it had just paid for and the next request started
  another. A quiet database answered a burst of retries with a burst of 500s. Now 45 s.
- **`transcripts.generated_by` had no `onDelete`**, which is `NO ACTION` — so deleting a user
  account failed outright once that account had generated a transcript. Nothing caught it earlier
  because nothing had ever written the column. Now `set null` (migration `0006`); cascade would be
  wrong, since the transcript belongs to the video, which already cascades from its owner.

The Phase 2 routes were also driven by hand against the live Neon project and the real B2 bucket:
sign up → create draft → init → mint part URLs → PUT three parts straight at the bucket → upload a
poster → complete → confirm the library, the presigned thumbnail and `/me`'s usage → delete →
confirm the ledger returned to zero. Every refusal path was exercised in the same run: a part
number past the ceiling (400), an oversized part body (**403 from B2 itself**, which is the signed
`Content-Length` holding), an incomplete part list (400), and `init` on an already-ready video
(409).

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

A **Render free web service**, deployed from `render.yaml`: `npm ci && npm run build`, started with
`node dist/main.js`. One ordinary long-lived Node process — no serverless shim, no bundler
gymnastics, and what runs in production is what runs when you type `npm run start:dev`.

Set every variable from `.env.example` in the Render dashboard, with `PUBLIC_ORIGIN` pointing at
the **web** deployment and `PROXY_SHARED_SECRET` matching it. Leave `PORT` alone — Render injects
it, and `main.ts` binds `0.0.0.0` on whatever it is given. Pinning it is the classic way to get a
deploy that hangs at "in progress" with a perfectly healthy process inside.

### Keeping the free instance awake

Render spins a free service down after **15 idle minutes**. An external pinger hitting
`/health/live` every 10 minutes prevents that; see provisioning step 4 for which service to use
and which two tempting options do not work.

Kept awake continuously, the service uses ~744 of the 750 free instance hours in a 31-day month.
That fits, and it is the whole reason this is viable — but it fits _once_. The 750 hours are per
workspace, not per service, so a second free service running alongside this one suspends both.

**The pinger must hit `/health/live`, not `/health`.** `/health` queries Postgres, and Neon's free
plan bills 100 CU-hours a month with a 5-minute suspend timer. A DB query every 10 minutes holds
the compute awake permanently: ~186 CU-hours, so the database would be exhausted around the middle
of the month. The keep-alive that saves the API would kill the database. `/health/live` touches
nothing, and a unit test asserts it stays that way.

### What the move off serverless bought

The former Vercel deployment needed a module-scope app cache, a `max: 1` connection pool, no
background work of any kind, and everything finished inside a 10-second function limit. All four
constraints are gone:

- a real connection pool (`max: 5`);
- `@nestjs/schedule` for §15.3's jobs — in-process, no HTTP endpoint, no `CRON_SECRET`, and safe
  to run unguarded precisely because the free plan cannot scale past one instance;
- **rate limiting in process memory instead of Upstash Redis** — one fewer account, two fewer env
  vars, two fewer dependencies, and no HTTP round trip in front of every sign-in. Same reasoning as
  the scheduler: a single instance makes a local `Map` the global view, and the platform enforces
  that rather than leaving it to discipline;
- no request duration ceiling — which is what made Phase 7's server-side transcription possible at
  all. A `generateContent` call on five minutes of audio runs well past any serverless function
  limit, and it now runs as a detached task after the request has already answered 202;
- websockets and SSE become available if §10.4's polling ever proves inadequate.

The price is 512 MB RAM and 0.1 CPU. Worth knowing: Argon2id is deliberately memory-hard at 19 MiB
per hash, so concurrent sign-ins are the one workload that could pressure that ceiling, and each
hash takes noticeably longer than the ~30 ms it does on a laptop. The rate limiter is what keeps
concurrency bounded.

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
- **Rate-limit counters do not survive a restart.** They live in process memory (§14.2), so every
  deploy and every instance move hands out fresh budgets. That is a real weakening, though a mild
  one: it happens at moments an attacker cannot choose, and online guessing is defeated by the
  limit holding across the hours an attack takes, not across a deploy. If this ever needs to
  survive restarts, a shared store comes back — but note that backing it with Postgres would put a
  write on Neon's compute budget for every limited request.
- **The keep-alive is a single point of failure.** If the pinger stops, the service sleeps, and
  because the web app reaches it through a server-side proxy the symptom is a 504 rather than a
  slow first load. Pick a pinger that alerts on failure (UptimeRobot does), and render the landing
  page statically so a cold backend never blocks the first thing a visitor sees (§22.4).
- **No edge caching.** Playback streams from origin on every view. Edge caching needs a custom
  domain, which the zero-cost constraint rules out. One-line fix if a domain ever appears.
- **B2 egress is finite** (3× stored bytes/month, ~24 GB at an 8 GiB budget ≈ 250 plays of a 95 MB
  video). R2's unconditional free egress is genuinely better; the daily hard cap is what bought
  billing safety instead.
- **A comment thread has no moderation beyond delete.** The author or the video's owner can remove
  one, and that is the whole of it — no reporting, no rate limit beyond §14.2's 10 per 5 minutes,
  no filtering. Adequate while sign-up is not public; see the allowlist note below, which is the
  same control.
- **Analytics are as honest as the browser reporting them.** `watchedMs` and `positionMs` arrive
  from the player, and while the session is verified against the caller's identity and every
  counter moves by `GREATEST`, a viewer who wants to inflate their own watch time on a video they
  are already allowed to see can. The consequence is bounded to the owner's own numbers.
- **A transcription running when the process restarts is lost.** Generation is a detached promise
  in memory, not a queue — a deploy mid-flight leaves a `generating` row that reads as `failed`
  after 10 minutes and has to be retried by hand. A durable queue is the fix and costs another
  service; the honest failure and a working retry button are what this buys instead.
- **`MAX_CONCURRENT_TRANSCRIPTIONS` is 2, per process.** It is a semaphore in memory, sized against
  512 MB, and correct only because the free plan cannot scale past one instance — the same
  assumption the rate limiter and the scheduler already make.
- **Free-tier Gemini prompts may be used to improve Google's products**, and the audio of a private
  recording is a prompt. Nothing about that is hidden from the user — the preference is asked
  during onboarding, transcripts are never generated without it, and a deployment that cannot
  accept it can simply leave `GENAI_API_KEY` unset.
- **Transcript audio is the one media body that reaches this process** (≤ 4 MB, held in memory
  while the request is validated). It is bounded and small, but it is a real departure from
  "no bytes here" and worth remembering when reasoning about the memory ceiling.
- **Signup will need an allowlist or invite code** before this is public. A video host with no
  moderation is an obvious target, and the allowlist is a storage control as much as an abuse
  control — it makes the set of principals who can cause a write enumerable (§14.3).

---

## Roadmap

Phases from `IMPLEMENTATION_PLAN.md` §20. Each ends with something demonstrable.

- [x] **Phase 0 — Foundation.** Nest skeleton, `/health`, Drizzle schema + first migration, auth
      wired, storage port, rate limiting, config validation, security middleware.
- [x] **Phase 1 — Auth.** `user_profile` creation hook, `GET /me`, `POST /me/onboarding`, auth
      writes rate limited. The screens, the protected routes and the Safari hard-refresh check are
      the web app's half of this phase and live in `noom-frontend`.
- [x] **Phase 2 — Record & upload.** Draft creation, multipart upload straight from the browser to
      B2, `HeadObject` verification, per-user quotas, the owner's library, the scheduled sweeper
      and reconcile, and the storage governor built in from the first upload rather than
      retrofitted. The recorder, OPFS buffering, the remux/poster step and the upload UI are the
      web app's half and live in `noom-frontend`.
- [x] **Phase 3 — Playback.** Presigned GETs on the owner's read and on `/watch/:slug`, a real
      `<video>` with a custom scrubber, and seeking that lands where it was asked to — verified in
      Chromium against a recording made, uploaded and played back in the same run.
- [x] **Phase 4 — Sharing.** `VideoAccessGuard` with §9.4's truth table under test, password
      protection, per-recipient invite links in place of the email grants the plan had to block,
      expiry, and an embed route.
- [x] **Phase 5 — Comments & views.** Timestamped threads with one level of replies, six
      reactions, view sessions with a 24-hour dedupe window, heartbeats, and the owner's analytics.
- [x] **Phase 6 — Folders & library.** A folder tree with depth, quota and cycle rules enforced
      against a partial unique index, server-side sort over four orderings, keyset pagination, a
      `hasTranscript` filter, and search that spans titles and transcript text.
- [x] **Phase 7 — AI.** Gemini transcription (one multimodal call → transcript, chapters, summary,
      suggested title), asynchronous server-side generation, transcript search, and two independent
      flags — the deployment's key and the user's preference. **Not Puter.js**; see the deviations
      table.
- [x] **Phase 8 — Hardening.** Most of this phase's API half had already landed early, because the
      controls it lists are not the kind that retrofit: rate limiting arrived in Phase 0, helmet and
      the proxy guard with it, the scheduled jobs became in-process the day this moved off
      serverless, and the storage governor was built in Phase 2 on §20's own instruction. What was
      actually left, and is now done: - **Sentry reports something.** `AllExceptionsFilter` is a global filter, which is the end of
      the line — Nest hands it the exception and never re-throws, so nothing downstream ever saw
      one and Sentry received nothing at all from a 500. It captures now, **5xx only**, and
      deliberately not via `@SentryExceptionCaptured()`: most of what this filter catches is a 404
      or a 400 doing its job, and a monitor that pages on ordinary refusals is one people learn to
      ignore. `SentryModule.forRoot()` gives the SDK Nest's request lifecycle so a report carries
      the route and the span rather than a bare stack. - **Profile pictures and the display-name route**, behind the web app's Account card. - **Docs**, which is this file.

      The interesting CSP is the web app's, and it is: `noom-frontend` mints a per-request nonce
                          and sends `strict-dynamic`. Nothing renders HTML here (§ architecture point 1), so
                          `contentSecurityPolicy: false` in `bootstrap.ts` stays exactly as it is.

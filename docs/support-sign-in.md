# Noom support sign-in

Photon Fox can request a 60-second, single-use link for a verified Noom customer. Opening it in a signed-out browser creates a read-only Better Auth session with a hard 20-minute lifetime. The customer keeps their own sessions. The operator uses **Exit support** to revoke the support session immediately.

Noom checks the target at issue and redemption. Existing accounts with unverified email and accounts listed in `ADMIN_USER_IDS` are ineligible. Noom has no account-ban state today. When a ban action is added, it must also make the account ineligible and revoke pending grants and active support sessions.

## Photon Fox integration

1. Add **Log in as customer** and **Copy sign-in link** on a live Noom user detail page. Use the user's immutable Noom ID and mint a fresh link for each action.
2. Run an owner-only server action. Validate the actual Photon Fox owner session and require recent sign-in, for example within 10 minutes. Derive `actorId` from that session. Keep the secret in the server environment and scope it to Noom and the deployment environment.
3. Send an HTTPS `POST` to the canonical Noom **frontend** origin at `/api/admin/v1/users/<userId>/impersonate`. The existing proxy forwards the request to Nest. Sign the public path including `/api`. Use no query string, exactly the JSON bytes you signed, and the three headers shown below.
4. Expect HTTP 201 with `{ grantId, code, expiresAt }`. Construct `/support/sign-in#code=<code>` on the configured Noom origin. Open it with opener isolation or copy it and show its expiry. The code is a temporary credential. Keep it out of logs, analytics, server-action errors, persistent storage, and any cache. The audit entry can contain `grantId`, actor, target, and outcome.
5. For an existing Noom login, copy a fresh link into an incognito window or separate browser profile. An existing Noom session returns a conflict and the code can still be used from a signed-out browser until it expires. If a request fails after claiming a code, generate a fresh link.

```ts
import { createHash, createHmac, randomBytes } from 'node:crypto';

// Run on the Photon Fox server after checking the owner session.
const path = `/api/admin/v1/users/${encodeURIComponent(noomUserId)}/impersonate`;
const body = JSON.stringify({ actorId: ownerSession.user.id });
const timestamp = String(Math.floor(Date.now() / 1000));
const nonce = randomBytes(16).toString('hex');
const bodyHash = createHash('sha256').update(body, 'utf8').digest('hex');
const message = ['POST', path, timestamp, nonce, bodyHash].join('\n');
const signature = createHmac('sha256', Buffer.from(noomAdminSecret, 'hex'))
  .update(message, 'utf8')
  .digest('hex');

const response = await fetch(new URL(path, noomOrigin), {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-Admin-Timestamp': timestamp,
    'X-Admin-Nonce': nonce,
    'X-Admin-Signature': signature,
  },
  body,
  cache: 'no-store',
  redirect: 'error',
});
```

The signing key is 32 random bytes encoded as 64 lowercase hex characters. The nonce is 16 random bytes encoded as 32 lowercase hex characters. Noom accepts signatures within 60 seconds of server time and stores the nonce under a unique constraint. IDs accept ASCII letters, digits, underscores, and hyphens, up to 128 characters. A successful request always returns a new grant.

| Issuance response                | Meaning                                                                             |
| -------------------------------- | ----------------------------------------------------------------------------------- |
| `201`                            | Link issued. `expiresAt` is an ISO timestamp.                                       |
| `400 invalid_support_request`    | Invalid signed JSON body.                                                           |
| `403 invalid_admin_signature`    | Missing or invalid signature, nonce, or timestamp.                                  |
| `404 support_target_unavailable` | The target is missing or ineligible. A generic `404` means the feature is disabled. |
| `409 admin_request_replayed`     | The signed nonce was already used.                                                  |
| `429`                            | Rate limit.                                                                         |
| `503`                            | Noom is in maintenance.                                                             |

## Noom behavior

- The handoff screen removes the fragment before posting the code to `/api/auth/support/redeem`. The endpoint checks the canonical browser origin. A page fetch alone has no authentication effect. The landing screen disables browser Sentry initialization and uses a no-referrer policy.
- Postgres stores only the code hash and claims it with a conditional update. Concurrent redemption creates at most one session. Better Auth signs a new host-only cookie, which the existing proxy forwards. The response body contains only a success flag.
- Nest allows support sessions to read the Library, owner recording details, playback, transcripts, and analytics. It denies downloads, view tracking, account changes, and recording mutations. Better Auth separately denies its normal account and session actions for live support sessions. The Noom UI hides write controls and shows a support banner. Verified users who have yet to complete onboarding show a setup-pending screen.
- The database caps session expiry even if the browser drops Better Auth's session-only preference cookie. Media URLs minted for support expire by the session deadline. Backblaze URLs already issued before **Exit support** can be used until their own expiration, and viewers can retain media they already received.
- The grant ID correlates issuance, claim, session start, and explicit exit. Rows record actor and target IDs plus timestamps. The daily cleanup uses `RETENTION_DAYS` (30 by default). Raw codes, signing keys, and cookies belong outside the audit trail.

## Deployment and smoke test

1. Rehearse and apply Drizzle migration `0012_support_sign_in` to the target Postgres database **before deploying the backend**. It adds the grant table and a nullable field used by the Better Auth schema. Existing session rows remain valid.
2. Deploy the backend and frontend. Leave `NOOM_ADMIN_SECRET` unset on Render until ready to test or enable issuance. Use the same per-environment value in Photon Fox later. The Noom frontend needs its existing proxy configuration and no signing key. Use the canonical domain matching the backend's `PUBLIC_ORIGIN`.
3. Enable the feature in the test environment. Use a disposable verified customer with a private test recording. Confirm the signed request works through the public Noom origin and an unsigned one fails. Verify signed-out redemption, the banner, playback, and the deny paths. Open a fresh link in a browser already logged in and confirm that account stays signed in. Try the same link in a private window, then verify replay and expiry fail. Exit and verify `/api/me` requires sign-in again.
4. Inspect Render, Vercel, and Sentry for credential redaction and verify the grant audit timestamps. Confirm production cookies are Secure and HttpOnly, and verify normal password sign-in and sign-out. Check the blocked maintenance behavior using staging.
5. To stop issuance and support access, remove `NOOM_ADMIN_SECRET` and redeploy the backend. During a signing-key incident, also revoke active support sessions and outstanding grants before enabling a new key. Rotation by itself preserves previously issued grants until they expire.

The backend has a real Postgres regression suite. Set `SUPPORT_TEST_DATABASE_URL` to a migrated disposable database and run `npm test -- support-sign-in.integration`.

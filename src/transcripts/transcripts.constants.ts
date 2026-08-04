/**
 * The audio containers `POST /videos/:id/transcript` accepts.
 *
 * An allow-list, and a short one. The value reaches us as a `Content-Type`
 * header, is forwarded to the model as the part's mime type, and decides how the
 * bytes are decoded — so it is exactly the sort of value that must be chosen
 * from a set rather than parsed out of what arrived. Ogg is what the web app
 * actually sends (mediabunny encodes Opus into it); the rest are here so a
 * different client, or a different extraction path on a browser that cannot
 * encode Opus, is not blocked by this list.
 */
export const AUDIO_MIME_TYPES = [
  'audio/ogg',
  'audio/opus',
  'audio/webm',
  'audio/mpeg',
  'audio/mp4',
  'audio/aac',
  'audio/wav',
  'audio/flac',
] as const;

/**
 * The ceiling on an uploaded audio body — **4 MB, and the number comes from the
 * proxy rather than from the model.**
 *
 * Everything the browser sends reaches this API through the Next.js app's
 * `/api/*` route (§2.4.2), which on Vercel is a serverless function with a hard
 * **4.5 MB request body limit** that no configuration raises. A 5-minute
 * recording extracted to mono Opus at 32 kbps is ~1.2 MB, so this leaves nearly
 * 4× headroom on the real workload while staying under the wall — and refusing
 * here produces a 413 that names the problem, instead of the platform's opaque
 * one from a layer the user cannot see.
 *
 * This is also the reason audio is extracted in the browser at all rather than
 * the video being sent: the same recording as MP4 is ~95 MB, and §2.4.2's
 * "video bytes never transit this API" is what makes a 512 MB instance viable.
 */
export const MAX_AUDIO_BYTES = 4 * 1024 * 1024;

/**
 * How long a `generating` row is believed before it is treated as abandoned
 * (§12.4 point 2).
 *
 * Generation is a background task in a single long-lived process, so a deploy
 * or a crash mid-run leaves a row that says `generating` with nothing running
 * behind it. Ten minutes is comfortably past the ~10 s a real call takes and
 * past `GENAI_TIMEOUT_MS`, so the only rows it reclaims are genuinely dead ones.
 *
 * Enforced on **read** rather than by a scheduled job: §15.3's jobs are 6-hourly
 * for Neon's compute budget, and "your transcript unsticks itself within six
 * hours" is not a recovery story. The read path derives it, so the retry button
 * works the moment the ten minutes are up.
 */
export const TRANSCRIPT_STALE_MS = 10 * 60 * 1000;

/**
 * How many generations may be in flight in this process at once.
 *
 * Each one holds its audio buffer — up to 4 MB, plus the same again base64-encoded
 * in the request body — for as long as the model takes, on an instance with
 * 512 MB and 0.1 CPU shared with Argon2id's 19 MiB-per-hash sign-ins (§2.3).
 * Two is not a throughput target; it is the number that keeps a burst of uploads
 * from turning into an OOM kill, and callers past it get a 503 they can retry
 * rather than an instance restart everyone shares.
 */
export const MAX_CONCURRENT_TRANSCRIPTIONS = 2;

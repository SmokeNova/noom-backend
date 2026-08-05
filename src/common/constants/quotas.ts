const MIB = 1024 * 1024;
const GIB = 1024 ** 3;

/**
 * The numbers that keep this project inside a free tier (§3.1, §14.1).
 *
 * Client-side checks against these are UX. **Server-side checks are the
 * control** — every one of these has an enforcement point named in §14.1, and
 * the per-user caps only decide how the global budget is shared out. The actual
 * protection against a storage bill is `globalStorageBudgetBytes` plus the
 * kill switch in §2.6.4.
 */
export const QUOTAS = {
  /**
   * ── per user ────────────────────────────────────────────────────────────
   *
   * A user's allowance is **ten recordings of up to five minutes**, and nothing
   * else. There is deliberately no per-user byte total: two limits the user can
   * count in their head bound the same thing a megabyte figure did — ten takes
   * at 300 s and 2.5 Mbps is ~940 MB worst case — and a byte total is the one
   * limit somebody hits without ever having done anything unreasonable, on the
   * take they cared about, with no way to predict it beforehand.
   *
   * `maxVideoBytes` stays because it is structural rather than an allowance:
   * it decides how many part URLs a video may ever be minted (§2.6.3), and the
   * per-video ceiling is what makes the *global* budget below enforceable.
   */
  maxVideosPerUser: 10,
  /**
   * Ten **generations**, not ten stored transcripts, and they do not come back.
   *
   * Unlike `maxVideosPerUser`, which rations stored bytes and is refunded on
   * delete, this rations a model call that has already happened. See
   * `user_profile.transcript_count`.
   */
  maxTranscriptsPerUser: 10,
  maxVideoDurationSec: 300,
  maxVideoBytes: 150 * MIB,
  maxFoldersPerUser: 20,
  maxFolderDepth: 3,
  maxAccessGrantsPerVideo: 25,
  maxCommentLength: 2000,

  // ── global (§2.6.4) ──────────────────────────────────────────────────────
  /** Default only — the live value comes from `GLOBAL_STORAGE_BUDGET_BYTES`. */
  globalStorageBudgetBytes: 8 * GIB,
  storageWarnRatio: 0.8,
  storageTripRatio: 1.0,
  /** An `upload/init` not completed within the hour has its bytes released. */
  reservationTtlSec: 60 * 60,
  /** Retries are legitimate; unbounded re-minting of a part URL is not. */
  maxPartUrlMints: 3,
} as const;

/**
 * Recording defaults, tuned to the storage budget above: 2.5 Mbps × 300 s / 8
 * lands a full-length recording at ~94 MB, comfortably under `maxVideoBytes`.
 */
export const RECORDING = {
  video: { width: 1280, height: 720, frameRate: 30 },
  videoBitsPerSecond: 2_500_000,
  audioBitsPerSecond: 128_000,
  maxDurationSec: 300,
  maxBytes: 150 * MIB,
} as const;

/**
 * Profile pictures. One per account, replaced rather than accumulated.
 *
 * The split between the three numbers is the whole design. **`maxBytes` is the
 * control** — it is signed into the presigned PUT and re-checked against
 * `HeadObject` afterwards, so it is enforced by the bucket and then by us.
 * `size` and `minSourceSize` are the *browser's* recipe: the picker refuses a
 * source smaller than 240 px (upscaling it into a 512 px circle is mush, and
 * telling someone that before they wait for an upload is kinder than after) and
 * re-encodes whatever it is given to a square JPEG at `size`. That re-encode is
 * why `maxBytes` can be as small as 2 MiB without anyone ever meeting it: a
 * 512 × 512 JPEG at quality 0.85 is ~60 KB, so the ceiling exists for a client
 * that is not ours rather than for a user with a large photo.
 */
export const AVATAR = {
  /** The square the browser re-encodes to. 2× a 256 px render on a retina panel. */
  size: 512,
  /** Refused in the picker, before anything is uploaded. */
  minSourceSize: 240,
  /** JPEG quality for the re-encode. */
  quality: 0.85,
  /** The server's ceiling, and the only number here that is enforced. */
  maxBytes: 2 * MIB,
  /** What a presigned avatar PUT may declare. An allow-list, never a parse. */
  contentTypes: ['image/jpeg', 'image/png', 'image/webp'],
  /** How long an avatar PUT URL stays valid. Small object, short window. */
  putUrlTtlSec: 5 * 60,
  /** How long the presigned GET on `/me` lasts. Re-minted on every read. */
  getUrlTtlSec: 6 * 60 * 60,
} as const;

/** The six reactions allowed on a comment (§10.3). */
export const COMMENT_REACTIONS = ['👍', '❤️', '😂', '🎉', '🤔', '👀'] as const;

export type CommentReaction = (typeof COMMENT_REACTIONS)[number];

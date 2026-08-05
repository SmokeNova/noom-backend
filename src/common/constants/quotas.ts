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

/** The six reactions allowed on a comment (§10.3). */
export const COMMENT_REACTIONS = ['👍', '❤️', '😂', '🎉', '🤔', '👀'] as const;

export type CommentReaction = (typeof COMMENT_REACTIONS)[number];

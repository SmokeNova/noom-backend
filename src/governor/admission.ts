import { QUOTAS } from '../common/constants/quotas';

/**
 * The admission decision, as a pure function (§2.6.4 step 2).
 *
 * Split out from the service on purpose. The transaction around it — `SELECT
 * ... FOR UPDATE` on `app_state`, then the reservation insert — is what makes
 * the decision *safe* under concurrency, but it is not what makes it *correct*.
 * Correctness is arithmetic on four numbers, and arithmetic is worth exhausting
 * in a unit test rather than in a database.
 */

export type AdmissionOutcome =
  | { admitted: true }
  | { admitted: false; reason: 'storage_paused' | 'storage_full' | 'video_too_large' };

export interface LedgerSnapshot {
  storageBytesUsed: number;
  storageBytesReserved: number;
  uploadsEnabled: boolean;
}

export interface AdmissionRequest {
  declaredSize: number;
  budgetBytes: number;
}

/**
 * Reserved bytes count against the budget exactly as used bytes do.
 *
 * That is the whole point of the reservation: without it, N simultaneous
 * `upload/init` calls each read the same "there is room", each pass, and the
 * budget is exceeded by N−1 videos. Counting promises alongside deliveries is
 * what turns a race into a queue.
 */
export function decideAdmission(
  state: LedgerSnapshot,
  request: AdmissionRequest,
): AdmissionOutcome {
  if (!state.uploadsEnabled) {
    return { admitted: false, reason: 'storage_paused' };
  }

  /**
   * Checked here as well as at `POST /videos`, and deliberately so: this is the
   * gate that mints an upload id, and a per-video ceiling enforced only at draft
   * creation would be a ceiling on the *declaration*, not on the upload.
   */
  if (request.declaredSize > QUOTAS.maxVideoBytes) {
    return { admitted: false, reason: 'video_too_large' };
  }

  const projected = state.storageBytesUsed + state.storageBytesReserved + request.declaredSize;
  if (projected > request.budgetBytes) {
    return { admitted: false, reason: 'storage_full' };
  }

  return { admitted: true };
}

/**
 * Whether the ledger has crossed the warning line (§2.6.4). Warning is
 * observability — it fires a log/Sentry event and nothing else — so it reads
 * `used` only. Reservations are promises that may yet be released, and alerting
 * on them would page on traffic rather than on occupancy.
 */
export function isOverWarnRatio(
  usedBytes: number,
  budgetBytes: number,
  warnRatio: number,
): boolean {
  return usedBytes >= budgetBytes * warnRatio;
}

/** Whether real, verified occupancy has reached the trip line. */
export function isOverTripRatio(
  usedBytes: number,
  budgetBytes: number,
  tripRatio: number,
): boolean {
  return usedBytes >= budgetBytes * tripRatio;
}

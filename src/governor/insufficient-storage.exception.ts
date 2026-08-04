import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * `507 Insufficient Storage`. Nest ships no exception for it, and the status
 * matters: §16 makes 507 `storage_full` and 503 `storage_paused` two distinct
 * things the web app must handle differently — one is "the budget is spent",
 * the other is "someone turned uploads off".
 *
 * Collapsing both into a 503 would leave the UI unable to tell a full disk from
 * a maintenance pause, and the recorder needs to say which.
 */
export class InsufficientStorageException extends HttpException {
  constructor(message: string, error = 'storage_full') {
    super({ error, message }, HttpStatus.INSUFFICIENT_STORAGE);
  }
}

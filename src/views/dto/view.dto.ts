import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { QUOTAS } from '../../common/constants/quotas';

/** A day. Nothing legitimate reports more watch time than that in one session. */
const MAX_WATCHED_MS = 24 * 60 * 60 * 1000;

/**
 * A heartbeat, every 15 seconds while the player is playing (§11.2).
 *
 * Every number here is the client's word for it, and the bounds are all this
 * layer can do about that — the service takes the maximum against what is
 * already stored rather than overwriting, so a heartbeat can only ever move
 * these forward, and a malicious one can at worst inflate the owner's own
 * analytics for the video it is already allowed to watch.
 */
export const heartbeatSchema = z
  .object({
    positionMs: z
      .number()
      .int()
      .min(0)
      .max(QUOTAS.maxVideoDurationSec * 1000),
    watchedMs: z.number().int().min(0).max(MAX_WATCHED_MS),
    completed: z.boolean().default(false),
  })
  .strict();

export type HeartbeatInput = z.infer<typeof heartbeatSchema>;

export class HeartbeatDto extends createZodDto(heartbeatSchema) {}

import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { QUOTAS } from '../../common/constants/quotas';

/**
 * Posting a comment (§10.1–10.2).
 *
 * `timestampMs` is what makes a comment a Loom comment rather than a YouTube
 * one — it renders as a chip that seeks and as a marker on the scrubber. It is
 * optional, because "this whole video is wrong" is also a comment.
 */
export const createCommentSchema = z
  .object({
    body: z.string().trim().min(1).max(QUOTAS.maxCommentLength),
    /**
     * Bounded by the recording limit rather than by the video's own duration:
     * the row's `durationMs` is the recorder's wall clock and the container's
     * may differ by a frame or two, so validating against it would reject a
     * legitimate comment on the last second of a video.
     */
    timestampMs: z
      .number()
      .int()
      .min(0)
      .max(QUOTAS.maxVideoDurationSec * 1000)
      .nullable()
      .optional(),
    /** A reply. One level only — the service refuses a reply to a reply. */
    parentId: z.string().uuid().nullable().optional(),
  })
  .strict();

export type CreateCommentInput = z.infer<typeof createCommentSchema>;

export class CreateCommentDto extends createZodDto(createCommentSchema) {}

/** Editing, within the fifteen-minute window. The timestamp is not editable. */
export const updateCommentSchema = z
  .object({ body: z.string().trim().min(1).max(QUOTAS.maxCommentLength) })
  .strict();

export type UpdateCommentInput = z.infer<typeof updateCommentSchema>;

export class UpdateCommentDto extends createZodDto(updateCommentSchema) {}

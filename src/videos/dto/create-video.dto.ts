import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { QUOTAS } from '../../common/constants/quotas';

/**
 * What the browser declares about a recording it has already finalized (§4.3
 * step 7).
 *
 * Every number here is a **claim**, and the schema treats it as one. The bounds
 * below are the cheap rejection — they stop a nonsense declaration before it
 * costs a transaction — but the control that matters is downstream: the part
 * ceiling makes the declared size an upper bound on what can be uploaded, and
 * `HeadObject` at complete overwrites the claim with the byte count the bucket
 * actually reports (§14.1).
 */
export const createVideoSchema = z
  .object({
    title: z.string().trim().min(1).max(200).default('Untitled recording'),

    durationMs: z
      .number()
      .int()
      .positive()
      .max(
        QUOTAS.maxVideoDurationSec * 1000,
        `A recording may not exceed ${QUOTAS.maxVideoDurationSec} seconds`,
      ),

    sizeBytes: z
      .number()
      .int()
      .positive()
      .max(QUOTAS.maxVideoBytes, `A recording may not exceed ${QUOTAS.maxVideoBytes} bytes`),

    /**
     * Validated against an allow-list rather than a pattern, in
     * `videoExtensionFor`. It decides the object key's extension and comes back
     * as a `Content-Type` on playback, so it is a value that reaches a response
     * header.
     */
    mimeType: z.string().trim().min(1).max(60),

    // Present for every real recording; optional because a track that reports no
    // settings should not cost the user their upload.
    width: z.number().int().positive().max(10_000).optional(),
    height: z.number().int().positive().max(10_000).optional(),

    /** What the browser's own picker resolved to — never what we asked for. */
    recordingMode: z.enum(['screen', 'window', 'tab']).optional(),
    hasAudio: z.boolean().default(true),

    /**
     * Where to file the recording, chosen on the save screen before the upload
     * starts (§13.1).
     *
     * Previously the only way in was `PATCH /videos/:id { folderId }` *after* a
     * save, which is a second round trip and a window — however short — in which
     * a recording the user filed into "Client work" is sitting in Unsorted. The
     * folder is part of what is being created, so it is created with it.
     *
     * `null` and omitted both mean the library's top level. The ownership check
     * is the same `assertOwnedFolder` the PATCH uses, and it is not optional:
     * without it this route would file *your* recording into *someone else's*
     * folder and confirm the id was real by answering 201 (§15.1).
     */
    folderId: z.string().uuid().nullable().optional(),
  })
  .strict();

export type CreateVideoInput = z.infer<typeof createVideoSchema>;

export class CreateVideoDto extends createZodDto(createVideoSchema) {}

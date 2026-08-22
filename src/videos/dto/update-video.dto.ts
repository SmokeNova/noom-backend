import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * What an owner may change about their own video (§16).
 *
 * Every field is optional and `.strict()` refuses unknown keys, so a `PATCH` is
 * a set of named intentions rather than a whole row the client could rewrite.
 * Three columns are conspicuously absent and must stay that way: `status`,
 * `sizeBytes` and `slug`. The first two are the storage governor's ledger seen
 * from the side — a client that could set `status: 'ready'` could put bytes on
 * the books that no `HeadObject` ever verified — and the third is the public
 * identifier, which is only unguessable because nobody chooses it.
 */
export const updateVideoSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    /** `null` clears it; an empty string is the same intention, spelled worse. */
    description: z.string().trim().max(5000).nullable().optional(),
    visibility: z.enum(['private', 'link']).optional(),
    allowDownload: z.boolean().optional(),
  })
  .strict();

export type UpdateVideoInput = z.infer<typeof updateVideoSchema>;

export class UpdateVideoDto extends createZodDto(updateVideoSchema) {}

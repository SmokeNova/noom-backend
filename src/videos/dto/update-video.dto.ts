import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../../auth/password';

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
    /**
     * Where the video is filed (§13.1's drag-to-move). `null` is the library's
     * top level. The service checks the folder is the **caller's** before
     * writing it — filing your own recording into someone else's folder is the
     * IDOR §13.1 warns about, and it is one line away from working.
     */
    folderId: z.string().uuid().nullable().optional(),
    visibility: z.enum(['private', 'link', 'restricted']).optional(),
    allowComments: z.boolean().optional(),
    allowDownload: z.boolean().optional(),
    /**
     * An expiry the owner sets for other people. `null` removes it. It is only
     * checked for non-owners (§9.4), so setting one in the past locks out
     * viewers without locking out the person who did it.
     */
    expiresAt: z.string().datetime().nullable().optional(),
    /**
     * Setting a password stores an Argon2id hash and bumps `passwordVersion`,
     * which revokes every access cookie already handed out. `null` clears it,
     * and bumps the version for the same reason: after "remove the password"
     * the old cookie must stop being the thing that gets someone in.
     */
    password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH).nullable().optional(),
  })
  .strict();

export type UpdateVideoInput = z.infer<typeof updateVideoSchema>;

export class UpdateVideoDto extends createZodDto(updateVideoSchema) {}

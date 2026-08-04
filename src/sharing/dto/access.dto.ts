import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { SLUG_LENGTH } from '../../common/ids';

/**
 * Inviting someone to a `restricted` video (§9.3, as amended 2026-08-01).
 *
 * The email is a **label**, which is why it is validated for shape and then
 * lowercased and forgotten about: it exists so the owner's access list reads
 * "ana@acme.co — invited" rather than a row of opaque tokens. The credential the
 * server mints alongside it is the thing that grants access.
 */
export const createAccessSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    /** `viewer` may watch; `commenter` may also post (§10.2). */
    role: z.enum(['viewer', 'commenter']).default('commenter'),
  })
  .strict();

export type CreateAccessInput = z.infer<typeof createAccessSchema>;

export class CreateAccessDto extends createZodDto(createAccessSchema) {}

/** Redeeming an invite link, once, against whichever account is signed in. */
export const claimAccessSchema = z
  .object({ token: z.string().trim().length(SLUG_LENGTH) })
  .strict();

export type ClaimAccessInput = z.infer<typeof claimAccessSchema>;

export class ClaimAccessDto extends createZodDto(claimAccessSchema) {}

/** The password a viewer types on a protected video (§9.4). */
export const videoPasswordSchema = z
  .object({
    /**
     * No minimum length here, deliberately. This is an *attempt*, not a
     * declaration: rejecting a short one with a 400 would tell an attacker the
     * password is at least N characters, and the only correct answer to a wrong
     * password is the same answer every time.
     */
    password: z.string().min(1).max(128),
  })
  .strict();

export type VideoPasswordInput = z.infer<typeof videoPasswordSchema>;

export class VideoPasswordDto extends createZodDto(videoPasswordSchema) {}

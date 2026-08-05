import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { AVATAR } from '../../common/constants/quotas';

/**
 * `PATCH /me/profile` — the Settings page's Account card.
 *
 * Separate from `PATCH /me/preferences` because they are different kinds of
 * thing rather than because the code is neater that way. A preference decides
 * what the API does on the user's behalf; `displayName` is **identity as far as
 * anyone else is concerned** — it is the name on every shared video — so it gets
 * a route whose name says so, and the length bound the column actually has.
 *
 * There is deliberately **no `email` here**. Changing an address is a
 * verification flow, and with no domain there is no way to send the message that
 * would prove the new one belongs to whoever typed it (§7.2.1). Accepting the
 * change without it would let anyone rewrite their account to somebody else's
 * address, which is worse than not offering it: the field is shown read-only,
 * and this schema being `.strict()` is what makes an `email` key a 400 rather
 * than a silent no-op.
 */
export const updateProfileSchema = z
  .object({
    displayName: z.string().trim().min(1, 'Enter your name').max(80),
  })
  .strict();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export class UpdateProfileDto extends createZodDto(updateProfileSchema) {}

/**
 * `POST /me/avatar/upload-url` — asking for somewhere to put a picture.
 *
 * Both fields are declarations, and both are checked twice. `contentType` is
 * matched against an allow-list here and signed into the URL, so the object
 * cannot be stored under a type we did not permit. `sizeBytes` is bounded here
 * and then signed as `Content-Length`, which B2 enforces to the byte — and the
 * commit call re-reads the real size with `HeadObject` regardless, because a
 * declaration is a claim and the ledger does not record claims (§2.6.4).
 */
export const avatarUploadUrlSchema = z
  .object({
    contentType: z.enum(AVATAR.contentTypes),
    sizeBytes: z
      .number()
      .int()
      .positive()
      .max(AVATAR.maxBytes, `A profile picture may not exceed ${AVATAR.maxBytes} bytes.`),
  })
  .strict();

export type AvatarUploadUrlInput = z.infer<typeof avatarUploadUrlSchema>;

export class AvatarUploadUrlDto extends createZodDto(avatarUploadUrlSchema) {}

/**
 * `PUT /me/avatar` — "the object is there, make it mine".
 *
 * The key comes back from the client because the client is what wrote the
 * object, and the alternative — parking a pending key on the profile row — is a
 * second piece of state with its own expiry to get wrong. What makes that safe
 * is `isAvatarKeyFor`: a key that does not sit under this user's own avatar
 * prefix is refused, so echoing back somebody else's video key gets a 400 rather
 * than a presigned URL to it.
 */
export const commitAvatarSchema = z
  .object({
    key: z.string().min(1).max(200),
  })
  .strict();

export type CommitAvatarInput = z.infer<typeof commitAvatarSchema>;

export class CommitAvatarDto extends createZodDto(commitAvatarSchema) {}

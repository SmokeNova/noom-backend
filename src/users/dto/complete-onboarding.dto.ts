import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * What the web app's three onboarding steps collect (§17, `/onboarding/*`).
 *
 * `.strict()` rather than a `ValidationPipe` whitelist: this project runs Zod
 * as its only validation layer, so rejecting unknown keys is a schema concern
 * (see the note on `APP_PIPE` in `app.module.ts`).
 */
export const completeOnboardingSchema = z
  .object({
    /** Shown on shared videos; the sign-up name is only a starting point. */
    displayName: z.string().trim().min(1, 'Enter your name').max(80),

    /** Free-form self-description. Nothing authorizes on it. */
    role: z.string().trim().min(1).max(40).optional(),

    workspaceName: z.string().trim().min(1).max(80).optional(),

    /**
     * Only `private` and `link` are offered. `restricted` is the third
     * `visibility` value but it is meaningless as a *default*: it means "only
     * the addresses on this video's access list", and a brand-new video has no
     * list, so defaulting to it would create videos nobody — including the
     * owner's intended audience — can open.
     */
    defaultVisibility: z.enum(['private', 'link']).default('private'),
  })
  .strict();

export type CompleteOnboardingInput = z.infer<typeof completeOnboardingSchema>;

export class CompleteOnboardingDto extends createZodDto(completeOnboardingSchema) {}

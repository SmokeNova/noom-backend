import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * What the web app's two onboarding steps collect (`/onboarding/*`).
 *
 * `.strict()` rather than a `ValidationPipe` whitelist: this project runs Zod
 * as its only validation layer, so rejecting unknown keys is a schema concern
 * (see the note on `APP_PIPE` in `app.module.ts`).
 */
export const completeOnboardingSchema = z
  .object({
    /**
     * New recordings start private or available to anyone with their link.
     */
    defaultVisibility: z.enum(['private', 'link']).default('private'),

    /**
     * The last onboarding step's question, and the default a new recording
     * inherits (§12).
     *
     * It replaced "connect your Puter account", which stopped being a question
     * anyone could be asked the moment AI moved to a key this deployment holds:
     * there is no account to connect, so the only thing left to decide is
     * whether transcripts happen on their own. Defaults to `true` here to match
     * the column — a body that omits it is a client that has not been updated,
     * and the honest reading of that is "the feature's own default".
     */
    transcriptsEnabled: z.boolean().default(true),
  })
  .strict();

export type CompleteOnboardingInput = z.infer<typeof completeOnboardingSchema>;

export class CompleteOnboardingDto extends createZodDto(completeOnboardingSchema) {}

/**
 * `PATCH /me/preferences` — the Settings page's half of the same switch.
 *
 * A route of its own rather than a general `PATCH /me`, because "preferences"
 * is a set with a property: nothing in it authorizes anything, so it needs no
 * more scrutiny than a length check. `displayName` and the quota counters live
 * on the same row and are deliberately not reachable here — the first belongs to
 * onboarding, and the second is the ledger's.
 */
export const updatePreferencesSchema = z
  .object({
    transcriptsEnabled: z.boolean().optional(),
    defaultVisibility: z.enum(['private', 'link']).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update.' });

export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;

export class UpdatePreferencesDto extends createZodDto(updatePreferencesSchema) {}

import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * The whole of `POST /videos/:id/ai-metadata`.
 *
 * `true` applies the suggested title, `false` dismisses it, and both clear the
 * suggestion — so the field is a decision rather than a value. See the note on
 * `TranscriptsService.applyMetadata` for why §16's `{ title?, summary?, chapters? }`
 * does not survive the move to server-side generation.
 */
export const aiMetadataSchema = z.object({ acceptTitle: z.boolean() }).strict();

export type AiMetadataInput = z.infer<typeof aiMetadataSchema>;

export class AiMetadataDto extends createZodDto(aiMetadataSchema) {}

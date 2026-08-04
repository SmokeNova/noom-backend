import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * `GET /videos` query string.
 *
 * Cursor pagination rather than offset: the library is ordered by `createdAt
 * DESC`, and a new recording landing between two page requests would shift
 * every offset by one — the user would see the same video twice and miss
 * another. A cursor names a position instead of counting one.
 */
export const listVideosSchema = z
  .object({
    /** ISO timestamp of the last row on the previous page. */
    cursor: z.string().datetime().optional(),
    limit: z.coerce.number().int().min(1).max(50).default(24),
    /**
     * Mirrors the library's sidebar filters. `all` is every visibility, and
     * `restricted` joined the list when sharing became real — before Phase 4 no
     * video could be in that state, so offering it would have been a filter
     * guaranteed to return nothing.
     */
    filter: z.enum(['all', 'link', 'private', 'restricted']).default('all'),
    q: z.string().trim().max(120).optional(),
  })
  .strict();

export type ListVideosQuery = z.infer<typeof listVideosSchema>;

export class ListVideosDto extends createZodDto(listVideosSchema) {}

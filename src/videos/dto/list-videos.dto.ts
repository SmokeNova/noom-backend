import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * The four orderings the library offers (§13.2).
 *
 * Every one of them is a column plus `id` as a tiebreak — see `orderFor` in
 * `videos.service.ts`. That second key is not decoration: two videos with the
 * same `view_count` have no defined order without it, so the same page fetched
 * twice can return the same row twice and skip another, which is precisely the
 * failure cursor pagination exists to avoid.
 */
export const VIDEO_SORTS = ['newest', 'oldest', 'most-viewed', 'longest'] as const;
export type VideoSort = (typeof VIDEO_SORTS)[number];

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
    /**
     * Opaque, and deliberately so. It used to be the ISO timestamp of the last
     * row, which stopped working the moment sorting became a choice: a cursor
     * into a `view_count` ordering is a number, not a date. The service encodes
     * whatever the active sort keys on together with the row's id; the client
     * echoes back the string it was handed and never parses it.
     */
    cursor: z.string().max(120).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(24),
    /**
     * Mirrors the library's sidebar filters. `all` is every visibility, and
     * `restricted` joined the list when sharing became real — before Phase 4 no
     * video could be in that state, so offering it would have been a filter
     * guaranteed to return nothing.
     */
    filter: z.enum(['all', 'link', 'private', 'restricted']).default('all'),
    q: z.string().trim().max(120).optional(),
    sort: z.enum(VIDEO_SORTS).default('newest'),
    /**
     * `root` is a value rather than an absence, because absent already means
     * something: "every folder". Without the distinction the library could ask
     * for everything or for one named folder, and never for "the videos I have
     * not filed anywhere" — which is where a new recording lands and therefore
     * the one view a user needs most.
     */
    folderId: z.union([z.literal('root'), z.string().uuid()]).optional(),
    /**
     * §13.2's "has transcript" filter. Coerced from the string a query param
     * always is: `?hasTranscript=false` must mean false, and `z.coerce.boolean`
     * would make it true — every non-empty string is truthy.
     */
    hasTranscript: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
  })
  .strict();

export type ListVideosQuery = z.infer<typeof listVideosSchema>;

export class ListVideosDto extends createZodDto(listVideosSchema) {}

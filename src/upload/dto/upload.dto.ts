import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { MAX_PARTS } from '../../storage/storage.constants';

/**
 * Which parts the uploader wants URLs for.
 *
 * A batch rather than one call per part: a 95 MB recording is 12 parts, and the
 * uploader wants them all before it starts pushing so it can run three at a
 * time. The *count* is bounded here; whether these particular numbers are
 * within the video's part ceiling is decided in the service, which is the only
 * place that knows the declared size (§2.6.3).
 */
export const partUrlsSchema = z
  .object({
    partNumbers: z
      .array(z.number().int().min(1).max(MAX_PARTS))
      .min(1)
      .max(64)
      .refine((numbers) => new Set(numbers).size === numbers.length, {
        message: 'partNumbers must not repeat',
      }),
  })
  .strict();

export type PartUrlsInput = z.infer<typeof partUrlsSchema>;
export class PartUrlsDto extends createZodDto(partUrlsSchema) {}

/**
 * The ETags the bucket returned for each part, which
 * `CompleteMultipartUpload` needs in order to assemble the object.
 *
 * The browser can only read them because the bucket's CORS policy exposes
 * `ETag` — without that line every multipart upload fails at this step with an
 * error that points nowhere near CORS (§8.2, `scripts/setup-bucket.ts`).
 */
export const completeUploadSchema = z
  .object({
    parts: z
      .array(
        z
          .object({
            partNumber: z.number().int().min(1).max(MAX_PARTS),
            etag: z.string().trim().min(1).max(200),
          })
          .strict(),
      )
      .min(1)
      .max(MAX_PARTS),
    /**
     * Whether the client also PUT a poster frame. It is only a hint: the server
     * confirms the object exists with a `HeadObject` before it writes
     * `thumbnailKey`, so a client that lies gets a video with no thumbnail
     * rather than a library full of broken images.
     */
    hasThumbnail: z.boolean().default(false),
  })
  .strict();

export type CompleteUploadInput = z.infer<typeof completeUploadSchema>;
export class CompleteUploadDto extends createZodDto(completeUploadSchema) {}

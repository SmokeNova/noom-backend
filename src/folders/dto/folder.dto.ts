import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * Folder names are labels the owner reads back, nothing more — no key is
 * derived from one, no route resolves on one, and nothing authorizes on one. So
 * the only rules are a length bound and "not blank": `varchar(100)` in the
 * schema, trimmed to match here so a name of five spaces is a 400 rather than a
 * folder with an invisible title.
 */
const folderName = z.string().trim().min(1, 'Give the folder a name').max(100);

export const createFolderSchema = z
  .object({
    name: folderName,
    /** Omitted or null means the root. */
    parentId: z.string().uuid().nullish(),
  })
  .strict();

/**
 * `parentId` distinguishes **absent** from **null**, and the difference is the
 * whole reason `.nullish()` is not `.optional()`. Absent means "leave it where
 * it is"; `null` means "move it to the root". Collapsing the two would make
 * renaming a nested folder silently move it out of its parent.
 */
export const updateFolderSchema = z
  .object({
    name: folderName.optional(),
    parentId: z.string().uuid().nullish(),
  })
  .strict()
  .refine((v) => v.name !== undefined || v.parentId !== undefined, {
    message: 'Nothing to update — send a name, a parentId, or both.',
  });

/**
 * What happens to what is inside (§16 `DELETE /folders/:id`).
 *
 * `move-to-root` is the default because it is the reversible one. A folder is
 * an organising device; deleting it is a statement about the folder, and taking
 * a user's recordings with it on a default would be inferring far more
 * intention than a click on a folder's overflow menu carries.
 */
export const deleteFolderSchema = z
  .object({
    strategy: z.enum(['move-to-root', 'delete-contents']).default('move-to-root'),
  })
  .strict();

export type CreateFolderInput = z.infer<typeof createFolderSchema>;
export type UpdateFolderInput = z.infer<typeof updateFolderSchema>;
export type DeleteFolderQuery = z.infer<typeof deleteFolderSchema>;

export class CreateFolderDto extends createZodDto(createFolderSchema) {}
export class UpdateFolderDto extends createZodDto(updateFolderSchema) {}
export class DeleteFolderDto extends createZodDto(deleteFolderSchema) {}

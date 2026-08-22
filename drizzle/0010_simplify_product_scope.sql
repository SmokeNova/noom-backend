-- Retired visibility states become private before the enum is narrowed.
UPDATE "videos" SET "visibility" = 'private' WHERE "visibility" = 'restricted';--> statement-breakpoint
UPDATE "user_profile" SET "default_visibility" = 'private' WHERE "default_visibility" = 'restricted';--> statement-breakpoint

-- Detach the only folder reference before removing its table.
ALTER TABLE "videos" DROP CONSTRAINT "videos_folder_id_folders_id_fk";--> statement-breakpoint
DROP INDEX "videos_folder_idx";--> statement-breakpoint

DROP TABLE "comment_reactions";--> statement-breakpoint
DROP TABLE "comments";--> statement-breakpoint
DROP TABLE "video_access";--> statement-breakpoint
DROP TABLE "folders";--> statement-breakpoint

-- PostgreSQL enums cannot remove a value in place, so recreate this one after
-- temporarily converting both consumers to text.
ALTER TABLE "user_profile" ALTER COLUMN "default_visibility" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "videos" ALTER COLUMN "visibility" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "user_profile" ALTER COLUMN "default_visibility" SET DATA TYPE text USING "default_visibility"::text;--> statement-breakpoint
ALTER TABLE "videos" ALTER COLUMN "visibility" SET DATA TYPE text USING "visibility"::text;--> statement-breakpoint
DROP TYPE "public"."visibility";--> statement-breakpoint
CREATE TYPE "public"."visibility" AS ENUM('private', 'link');--> statement-breakpoint
ALTER TABLE "user_profile" ALTER COLUMN "default_visibility" SET DATA TYPE "public"."visibility" USING "default_visibility"::"public"."visibility";--> statement-breakpoint
ALTER TABLE "videos" ALTER COLUMN "visibility" SET DATA TYPE "public"."visibility" USING "visibility"::"public"."visibility";--> statement-breakpoint
ALTER TABLE "user_profile" ALTER COLUMN "default_visibility" SET DEFAULT 'private'::"public"."visibility";--> statement-breakpoint
ALTER TABLE "videos" ALTER COLUMN "visibility" SET DEFAULT 'link'::"public"."visibility";--> statement-breakpoint

ALTER TABLE "user_profile" DROP COLUMN "role";--> statement-breakpoint
ALTER TABLE "videos" DROP COLUMN "folder_id";--> statement-breakpoint
ALTER TABLE "videos" DROP COLUMN "password_hash";--> statement-breakpoint
ALTER TABLE "videos" DROP COLUMN "password_version";--> statement-breakpoint
ALTER TABLE "videos" DROP COLUMN "allow_comments";--> statement-breakpoint
ALTER TABLE "videos" DROP COLUMN "expires_at";--> statement-breakpoint
ALTER TABLE "videos" DROP COLUMN "comment_count";--> statement-breakpoint
DROP TYPE "public"."access_role";

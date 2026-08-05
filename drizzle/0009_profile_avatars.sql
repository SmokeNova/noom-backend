ALTER TABLE "user_profile" ADD COLUMN "avatar_key" text;--> statement-breakpoint
ALTER TABLE "user_profile" ADD COLUMN "avatar_bytes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "user_profile" DROP COLUMN "avatar_url";
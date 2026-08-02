ALTER TABLE "user_profile" ADD COLUMN "role" varchar(40);--> statement-breakpoint
ALTER TABLE "user_profile" ADD COLUMN "workspace_name" varchar(80);--> statement-breakpoint
ALTER TABLE "user_profile" ADD COLUMN "default_visibility" "visibility" DEFAULT 'private' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_profile" ADD COLUMN "onboarding_completed_at" timestamp with time zone;
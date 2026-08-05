ALTER TABLE "user_profile" ADD COLUMN "transcripts_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "videos" ADD COLUMN "transcript_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "videos" ADD COLUMN "transcript_error" varchar(40);--> statement-breakpoint
CREATE UNIQUE INDEX "folders_unique_root_name_idx" ON "folders" USING btree ("owner_id","name") WHERE "folders"."parent_id" is null;
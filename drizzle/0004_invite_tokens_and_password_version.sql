ALTER TABLE "videos" ADD COLUMN "password_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "video_access" ADD COLUMN "token" varchar(22) NOT NULL;--> statement-breakpoint
ALTER TABLE "video_access" ADD COLUMN "claimed_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "video_access_user_idx" ON "video_access" USING btree ("video_id","user_id");--> statement-breakpoint
ALTER TABLE "video_access" ADD CONSTRAINT "video_access_token_unique" UNIQUE("token");
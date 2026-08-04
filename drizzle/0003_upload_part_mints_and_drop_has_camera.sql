ALTER TABLE "upload_reservations" ADD COLUMN "part_mints" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "videos" DROP COLUMN "has_camera";
ALTER TABLE "user_profile" ADD COLUMN "transcript_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Backfill from what exists, so accounts that generated transcripts before the
-- cap arrived start honest rather than with ten fresh ones. Counted through
-- `videos.owner_id` rather than `transcripts.generated_by`, which is nullable
-- by design (it is set to null when the generating account is deleted, while
-- the transcript survives with its video).
UPDATE "user_profile" SET "transcript_count" = (
  SELECT count(*) FROM "transcripts" t
  JOIN "videos" v ON v."id" = t."video_id"
  WHERE v."owner_id" = "user_profile"."user_id"
);

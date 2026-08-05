ALTER TABLE "transcripts" DROP CONSTRAINT "transcripts_generated_by_user_id_fk";
--> statement-breakpoint
ALTER TABLE "transcripts" ADD CONSTRAINT "transcripts_generated_by_user_id_fk" FOREIGN KEY ("generated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
CREATE TABLE "support_grant" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nonce" text NOT NULL,
	"code_hash" text NOT NULL,
	"actor_id" text NOT NULL,
	"user_id" text NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"claimed_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"exited_at" timestamp with time zone,
	CONSTRAINT "support_grant_nonce_unique" UNIQUE("nonce"),
	CONSTRAINT "support_grant_code_hash_unique" UNIQUE("code_hash")
);
--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN "support_grant_id" text;--> statement-breakpoint
CREATE INDEX "support_grant_issued_at_idx" ON "support_grant" USING btree ("issued_at");--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_support_max_lifetime" CHECK ("session"."support_grant_id" is null or "session"."expires_at" <= "session"."created_at" + interval '20 minutes');
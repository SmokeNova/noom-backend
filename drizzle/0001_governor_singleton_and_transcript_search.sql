-- Things Drizzle's schema DSL cannot express, plus one seed row.
-- Written by hand on purpose; `drizzle-kit generate` will not touch this file.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. app_state is a singleton (IMPLEMENTATION_PLAN §5.9)
--
-- The storage governor takes `SELECT ... FOR UPDATE` on this row to serialize
-- every upload admission decision. That only works if there is exactly one row,
-- so the constraint enforces it in the database rather than by convention.
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE "app_state"
  ADD CONSTRAINT "app_state_singleton_check" CHECK ("id" = 1);
--> statement-breakpoint

-- The governor reads this row on every upload, so it has to exist before the
-- first request rather than be created lazily by whichever call arrives first.
INSERT INTO "app_state" ("id") VALUES (1) ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Full-text search over transcripts (§5.8, §12.5)
--
-- A generated column keeps the vector in lockstep with `text` with no trigger
-- and no application-side write, so the two cannot drift.
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE "transcripts"
  ADD COLUMN "search_vector" tsvector
  GENERATED ALWAYS AS (to_tsvector('english', "text")) STORED;
--> statement-breakpoint

CREATE INDEX "transcripts_search_idx" ON "transcripts" USING GIN ("search_vector");

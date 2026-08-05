-- Noom is single-user by design (§24 open question 3, answered "single-user").
-- `workspace_name` was collected by onboarding, stored here, returned by
-- `GET /me` — and rendered by nothing at all. Removing the question is the
-- point; leaving a dead column behind would only make the next reader wonder
-- what reads it.
ALTER TABLE "user_profile" DROP COLUMN "workspace_name";

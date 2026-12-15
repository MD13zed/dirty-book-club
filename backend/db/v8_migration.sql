-- v8 Migration — run in Neon SQL Editor BEFORE deploying 3.9.0
-- Safe to run more than once.
--   members.reading_goal  — a member's own "books this year" goal (shown on their profile)
--   books.botm_due        — "finish by" date for a Book of the Month (drives the countdown banner)
--   books.botm_questions  — discussion questions for a Book of the Month, one per line

ALTER TABLE members ADD COLUMN IF NOT EXISTS reading_goal   INT
  CHECK (reading_goal IS NULL OR reading_goal BETWEEN 1 AND 1000);
ALTER TABLE books   ADD COLUMN IF NOT EXISTS botm_due       DATE;
ALTER TABLE books   ADD COLUMN IF NOT EXISTS botm_questions TEXT;

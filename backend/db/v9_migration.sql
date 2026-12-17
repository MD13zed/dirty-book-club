-- v9 Migration — run in Neon SQL Editor BEFORE deploying 3.11.0
-- Safe to run more than once.
--   reviews.spice — a member's own spice rating for a book, 1 (mild) to 5 (scorching); NULL = not rated.
--   It is separate from the star rating, so a book can be 5 stars and 2 peppers.

ALTER TABLE reviews ADD COLUMN IF NOT EXISTS spice SMALLINT
  CHECK (spice IS NULL OR spice BETWEEN 1 AND 5);

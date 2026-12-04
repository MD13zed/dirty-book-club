-- v7 Migration — Krillion (krillion.io) daily scores — run in Neon SQL Editor

CREATE TABLE IF NOT EXISTS krillion_scores (
  id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id     UUID         NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  score         INTEGER      NOT NULL CHECK (score >= 0 AND score <= 1000),
  dive_number   INTEGER,
  play_date     DATE         NOT NULL,
  submitted_at  TIMESTAMPTZ  DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (member_id, play_date)
);
CREATE INDEX IF NOT EXISTS idx_krillion_scores_date ON krillion_scores(play_date);

-- The Spicy Shelf — PostgreSQL schema (Neon)
--
-- The CURRENT, complete schema. Every statement is idempotent, so it is safe to run on a fresh
-- database or re-run on an existing one in the Neon SQL Editor.
-- The numbered v*_migration.sql files are the upgrade steps that got an older database here;
-- a brand-new database only needs this file.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ── Members ──────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS members (
  id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  discord_id    VARCHAR(64)  UNIQUE NOT NULL,
  username      VARCHAR(100) NOT NULL,
  display_name  VARCHAR(100),
  avatar_url    VARCHAR(500),
  bio           TEXT,
  is_admin      BOOLEAN      DEFAULT FALSE,
  theme         VARCHAR(30)  DEFAULT 'dark-purple',
  reading_goal  INT          CHECK (reading_goal IS NULL OR reading_goal BETWEEN 1 AND 1000),  -- v8
  avoid_tw      TEXT[]       NOT NULL DEFAULT '{}',                                            -- v10: trigger warnings to flag
  guild_checked_at TIMESTAMPTZ,                                                                -- v10: last Discord server-membership check
  joined_at     TIMESTAMPTZ  DEFAULT CURRENT_TIMESTAMP,
  last_seen     TIMESTAMPTZ  DEFAULT CURRENT_TIMESTAMP
);

-- ── Books ────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS books (
  id             UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  title          VARCHAR(500) NOT NULL,
  author         VARCHAR(300) DEFAULT '',
  series         VARCHAR(300) DEFAULT '',
  cover_url      VARCHAR(500) DEFAULT '',
  date_read      DATE,
  total_pages    INT          DEFAULT NULL,
  source         VARCHAR(50)  DEFAULT 'manual',
  botm_month     VARCHAR(50)  DEFAULT NULL,   -- "October 2026"
  botm_due       DATE         DEFAULT NULL,   -- v8: finish-by date for the Book of the Month
  botm_questions TEXT         DEFAULT NULL,   -- v8: discussion questions, one per line
  added_by       UUID         REFERENCES members(id) ON DELETE SET NULL,
  added_at       TIMESTAMPTZ  DEFAULT CURRENT_TIMESTAMP
);

-- Genres (up to 8 per book — enforced by the API)
CREATE TABLE IF NOT EXISTS book_genres (
  book_id UUID         NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  genre   VARCHAR(100) NOT NULL,
  PRIMARY KEY (book_id, genre)
);

-- Trigger warnings
CREATE TABLE IF NOT EXISTS book_tw (
  book_id UUID         NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  tag     VARCHAR(100) NOT NULL,
  PRIMARY KEY (book_id, tag)
);

-- ── Reviews & reading progress ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS reviews (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id    UUID        NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  member_id  UUID        NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  rating     SMALLINT    DEFAULT 0 CHECK (rating BETWEEN 0 AND 5),
  notes      TEXT,
  spice      SMALLINT CHECK (spice IS NULL OR spice BETWEEN 1 AND 5),   -- v9: member's own spice rating, NULL = none
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,  -- when first written (updated_at changes on every edit)
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (book_id, member_id)
);

CREATE TABLE IF NOT EXISTS reading_progress (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id      UUID        NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  member_id    UUID        NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  status       VARCHAR(20) DEFAULT 'want_to_read'
                 CHECK (status IN ('want_to_read','reading','finished','dnf')),
  total_pages  INT         DEFAULT NULL,
  current_page INT         DEFAULT 0,
  started_at   DATE        DEFAULT NULL,
  finished_at  DATE        DEFAULT NULL,
  dnf_reason   TEXT        DEFAULT NULL,
  updated_at   TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (book_id, member_id)
);

-- ── Nominations & votes ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS nominations (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id      UUID        NOT NULL UNIQUE REFERENCES books(id) ON DELETE CASCADE,
  nominated_by UUID        NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  nominated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS nomination_votes (
  nomination_id UUID NOT NULL REFERENCES nominations(id) ON DELETE CASCADE,
  member_id     UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  voted_at      TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (nomination_id, member_id)
);

-- ── Cron bookkeeping (stops a job posting twice) ─────────────────────────────
CREATE TABLE IF NOT EXISTS cron_runs (
  job     TEXT        NOT NULL,
  run_key TEXT        NOT NULL,
  ran_at  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (job, run_key)
);

-- ── Daily games ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS dialed_scores (
  id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id     UUID         NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  score         NUMERIC(5,2) NOT NULL CHECK (score >= 0 AND score <= 50),
  play_date     DATE         NOT NULL DEFAULT CURRENT_DATE,
  submitted_at  TIMESTAMPTZ  DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (member_id, play_date)
);

-- Tracks the single live Dialed leaderboard message so it can be edited in place
CREATE TABLE IF NOT EXISTS dialed_leaderboard_state (
  id          SMALLINT PRIMARY KEY DEFAULT 1,
  channel_id  VARCHAR(64),
  message_id  VARCHAR(64),
  board_date  DATE,
  CONSTRAINT dialed_state_single_row CHECK (id = 1)
);

CREATE TABLE IF NOT EXISTS krillion_scores (
  id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id     UUID         NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  score         INTEGER      NOT NULL CHECK (score >= 0 AND score <= 1000),
  dive_number   INTEGER,
  play_date     DATE         NOT NULL,
  submitted_at  TIMESTAMPTZ  DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (member_id, play_date)
);

-- ── Indexes ──────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_books_added_at      ON books(added_at DESC);
CREATE INDEX IF NOT EXISTS idx_books_date_read     ON books(date_read DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_book        ON reviews(book_id);
CREATE INDEX IF NOT EXISTS idx_reviews_member      ON reviews(member_id);
CREATE INDEX IF NOT EXISTS idx_progress_member     ON reading_progress(member_id);
CREATE INDEX IF NOT EXISTS idx_progress_book       ON reading_progress(book_id);
CREATE INDEX IF NOT EXISTS idx_book_genres_book    ON book_genres(book_id);
CREATE INDEX IF NOT EXISTS idx_book_tw             ON book_tw(book_id);
CREATE INDEX IF NOT EXISTS idx_nom_votes           ON nomination_votes(nomination_id);
CREATE INDEX IF NOT EXISTS idx_dialed_scores_date  ON dialed_scores(play_date);
CREATE INDEX IF NOT EXISTS idx_krillion_scores_date ON krillion_scores(play_date);

-- v10 Migration — run in Neon SQL Editor BEFORE deploying 3.13.0
-- Safe to run more than once.
--   members.guild_checked_at — when we last confirmed (with Discord) that the member is still in the server
--   members.avoid_tw         — trigger-warning tags a member wants flagged on books

ALTER TABLE members ADD COLUMN IF NOT EXISTS guild_checked_at TIMESTAMPTZ;
ALTER TABLE members ADD COLUMN IF NOT EXISTS avoid_tw TEXT[] NOT NULL DEFAULT '{}';

-- Migration number: 0009 	 feedback_reports
-- ENH-0057: "Tell us" bug and idea reports from signed-in kids and admins, listed on the admin page.
-- Additive only: a NEW table and its index, no existing table is changed or rebuilt, no backfill.
-- (0008 is BUG-0044's; this migration is applied after it.)
--
-- - message: the kid's own words (1-500 characters, control characters other than newline
--   removed by the Worker). PRIVATE: it lives only here and on the admin page. Never log it,
--   never copy rows into fixtures, smoke output or job summaries (the repo is public).
-- - path / app_id / lang / app_version / screen ("<w>x<h>" CSS px) / text_scale (percent): the
--   context the dialog shows the kid before sending. No user agent, no IP.
-- - "Done" on the admin page deletes the row; at most 200 rows are kept (checked by the Worker).
-- - Rollback-safe: builds before ENH-0057 (v0.13.x) never read or write this table.
-- - ON DELETE CASCADE: deleting a kid deletes their reports (ENH-0008).
--   NOTE (ADR-0005) for any migration that rebuilds `users`: this table references users(id), so
--   a rebuild must keep its rows (same as sessions/app_progress/app_results/user_rewards/
--   user_daily_goal).

CREATE TABLE feedback_reports (
  id           INTEGER PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kind         TEXT    NOT NULL CHECK (kind IN ('bug', 'idea')),
  message      TEXT    NOT NULL CHECK (length(message) BETWEEN 1 AND 500),
  path         TEXT    NOT NULL,
  app_id       TEXT,
  lang         TEXT    NOT NULL,
  app_version  TEXT    NOT NULL,
  screen       TEXT    NOT NULL,
  text_scale   INTEGER NOT NULL,
  created_at   TEXT    NOT NULL
);

CREATE INDEX feedback_reports_created_at ON feedback_reports (created_at);

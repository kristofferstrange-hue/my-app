-- Migration number: 0007 	 user_daily_goal
-- ENH-0020: daily goal (3 counted rounds per Europe/Oslo day) and "days in a row".
-- Additive only: a NEW table, no existing table is changed or rebuilt, no backfill.
--
-- - day / rounds: the Oslo day (YYYY-MM-DD) and the rounds with xpAwarded > 0 counted on it.
-- - streak / last_met_day: days in a row with the goal met, ending on last_met_day.
--   '' means "never". Rules: src/shared/daily-goal.ts.
-- - Written only by the Worker, in the same D1 batch as the saved round (src/worker/db/daily-goal.ts).
-- - Rollback-safe: builds before ENH-0020 (v0.12.x) never read or write this table; rounds saved
--   on such a build simply do not count.
-- - ON DELETE CASCADE: deleting a kid deletes their row (ENH-0008).
--   NOTE (ADR-0005) for any migration that rebuilds `users`: this table references users(id), so
--   a rebuild must keep its rows (same as sessions/app_progress/app_results/user_rewards).

CREATE TABLE user_daily_goal (
  user_id       INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  day           TEXT    NOT NULL DEFAULT '',
  rounds        INTEGER NOT NULL DEFAULT 0 CHECK (rounds >= 0),
  streak        INTEGER NOT NULL DEFAULT 0 CHECK (streak >= 0),
  last_met_day  TEXT    NOT NULL DEFAULT '',
  updated_at    TEXT    NOT NULL
);

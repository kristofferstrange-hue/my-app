-- Migration number: 0004 	 user_rewards
-- ENH-0035: reward track. One row per kid. Additive: no existing table is changed.
--
-- - reward_xp only goes up; rewards unlock at thresholds in src/shared/rewards.ts.
-- - day / day_xp: the Europe/Oslo day (YYYY-MM-DD) and the reward XP counted on it (cap 400).
--   day = '' means no round counted yet.
-- - Written only by the Worker, in the same D1 batch as the saved round.
-- - ON DELETE CASCADE: deleting a kid deletes their rewards (ENH-0008).
--   NOTE for any migration that rebuilds `users` (e.g. 0003, ENH-0036): this table references
--   users(id), so a rebuild must keep its rows (same order as sessions/app_progress/app_results).

CREATE TABLE user_rewards (
  user_id     INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  reward_xp   INTEGER NOT NULL DEFAULT 0 CHECK (reward_xp >= 0),
  day         TEXT    NOT NULL DEFAULT '',
  day_xp      INTEGER NOT NULL DEFAULT 0 CHECK (day_xp >= 0),
  updated_at  TEXT    NOT NULL
);

-- Welcome for kids who already have game XP: their total game XP, at most 1000
-- (WELCOME_REWARD_XP_MAX). It does not count towards any day's cap.
INSERT INTO user_rewards (user_id, reward_xp, day, day_xp, updated_at)
SELECT user_id, MIN(SUM(xp), 1000), '', 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM app_progress
GROUP BY user_id
HAVING SUM(xp) > 0;

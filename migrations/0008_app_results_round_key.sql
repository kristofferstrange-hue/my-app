-- Migration number: 0008 	 app_results_round_key
-- BUG-0044: a round must be stored once, even when the answer to "save" is lost and the kid
-- presses "Try again". The game host sends an `Idempotency-Key` header (a UUID per submission,
-- reused only when the same body is resent after a failure); the Worker stores it here.
--
-- Additive only: one NEW nullable column on app_results and one NEW partial unique index. No
-- table is rebuilt, no existing row changes, no backfill (old rows keep round_key NULL).
--
-- - round_key: the submission's key, or NULL for rounds saved without one (before 0008, or a
--   page still open from v0.13.0). NULL rows are not in the index, so they never conflict.
-- - The unique index is per user: the same key from two kids is two rounds.
-- - Rollback-safe: v0.13.0 names its columns in every app_results query (INSERT, SELECT,
--   DELETE), so it saves rounds with round_key NULL, which the partial index ignores.
--   NOTE (ADR-0005) for any migration that rebuilds `app_results` or `users`: keep this column
--   and recreate the index.

ALTER TABLE app_results ADD COLUMN round_key TEXT;

CREATE UNIQUE INDEX idx_app_results_round_key ON app_results (user_id, round_key)
  WHERE round_key IS NOT NULL;

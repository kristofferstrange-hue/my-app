-- Migration number: 0005 	 language_fr
-- ENH-0036: allow French. `users.language` and `account_requests.language` get
-- CHECK (language IN ('en', 'nb', 'fr')). SQLite cannot change a CHECK in place, so both tables
-- are rebuilt. Nothing else about the schema changes.
--
-- DATA-LOSS TRAP (read before editing): D1 enforces foreign keys, and `DROP TABLE users` runs an
-- implicit `DELETE FROM users` first. That DELETE fires `ON DELETE CASCADE` on sessions,
-- app_progress, app_results and user_rewards (0004) and empties them. Deferring foreign keys
-- does not stop cascade actions (and D1 offers `defer_foreign_keys`, not switching them off).
-- A plain "create users_new, copy, drop users, rename" rebuild therefore loses every session,
-- progress row, result and reward (the migration test proves it). This file instead:
--
--   1. copy users, account_requests and the four child tables to plain backup tables,
--   2. drop the children (user_rewards, app_results, app_progress, sessions), then users and
--      account_requests,
--   3. recreate users and account_requests with the new CHECK, then the children with their
--      foreign keys and indexes, exactly as in 0002 (sessions, app_progress, app_results) and
--      0004 (user_rewards),
--   4. copy every row back with explicit column lists (ids are kept, so foreign keys still match),
--   5. drop the backups.
--
-- The backups keep the data, and dropping the children first means the cascade has nothing to
-- delete at all. Do not reorder. Tests apply the file as one D1 batch (one transaction).
-- Numbered 0005 so it runs after 0004_user_rewards (ENH-0035). Every table that references
-- users(id) after 0004: sessions, app_progress, app_results, user_rewards. A new child table of
-- users added before this ships must be added here too.
-- login_attempts and admin_setup_codes are not touched. Proven by
-- src/worker/db/migration-0005.test.ts (row counts and contents of every table before/after).
-- Before running this on production, note a D1 Time Travel restore point (docs/runbook.md).

-- 1. Backups (no constraints, no foreign keys).
CREATE TABLE _m0005_users AS
  SELECT id, username, pin_hash, role, language, created_at, updated_at FROM users;
CREATE TABLE _m0005_account_requests AS
  SELECT id, username, pin_hash, language, created_at FROM account_requests;
CREATE TABLE _m0005_sessions AS
  SELECT token_hash, user_id, created_at, expires_at, refreshed_at FROM sessions;
CREATE TABLE _m0005_app_progress AS
  SELECT user_id, app_id, schema_version, xp, level, data, updated_at FROM app_progress;
CREATE TABLE _m0005_app_results AS
  SELECT id, user_id, app_id, result, xp_awarded, created_at FROM app_results;
CREATE TABLE _m0005_user_rewards AS
  SELECT user_id, reward_xp, day, day_xp, updated_at FROM user_rewards;

-- 2. Drop children first, then the parents. Their indexes go with them.
DROP TABLE user_rewards;
DROP TABLE app_results;
DROP TABLE app_progress;
DROP TABLE sessions;
DROP TABLE users;
DROP TABLE account_requests;

-- 3a. Parents with the new language CHECK (otherwise identical to 0002).
CREATE TABLE users (
  id          INTEGER PRIMARY KEY,
  username    TEXT    NOT NULL UNIQUE
              CHECK (length(username) BETWEEN 3 AND 20
                     AND username = lower(username)
                     AND username NOT GLOB '*[^a-z0-9_-]*'),
  pin_hash    TEXT    NOT NULL CHECK (pin_hash LIKE 'pbkdf2-sha256$%'),
  role        TEXT    NOT NULL DEFAULT 'learner' CHECK (role IN ('learner', 'admin')),
  language    TEXT    NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'nb', 'fr')),
  created_at  TEXT    NOT NULL,
  updated_at  TEXT    NOT NULL
);

CREATE INDEX idx_users_role ON users (role);

CREATE TABLE account_requests (
  id          INTEGER PRIMARY KEY,
  username    TEXT    NOT NULL UNIQUE
              CHECK (length(username) BETWEEN 3 AND 20
                     AND username = lower(username)
                     AND username NOT GLOB '*[^a-z0-9_-]*'),
  pin_hash    TEXT    NOT NULL CHECK (pin_hash LIKE 'pbkdf2-sha256$%'),
  language    TEXT    NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'nb', 'fr')),
  created_at  TEXT    NOT NULL
);

CREATE INDEX idx_account_requests_created_at ON account_requests (created_at);

-- 3b. Children, unchanged from 0002 and 0004.
CREATE TABLE sessions (
  token_hash    TEXT    PRIMARY KEY
                CHECK (length(token_hash) = 64 AND token_hash NOT GLOB '*[^0-9a-f]*'),
  user_id       INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at    TEXT    NOT NULL,
  expires_at    TEXT    NOT NULL,
  refreshed_at  TEXT    NOT NULL
);

CREATE INDEX idx_sessions_user_id ON sessions (user_id);
CREATE INDEX idx_sessions_expires_at ON sessions (expires_at);

CREATE TABLE app_progress (
  user_id         INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  app_id          TEXT    NOT NULL,
  schema_version  INTEGER NOT NULL,
  xp              INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  level           INTEGER NOT NULL DEFAULT 1 CHECK (level >= 0),
  data            TEXT    NOT NULL DEFAULT '{}' CHECK (json_valid(data)),
  updated_at      TEXT    NOT NULL,
  PRIMARY KEY (user_id, app_id)
);

CREATE TABLE app_results (
  id          INTEGER PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  app_id      TEXT    NOT NULL,
  result      TEXT    NOT NULL CHECK (json_valid(result)),
  xp_awarded  INTEGER NOT NULL DEFAULT 0 CHECK (xp_awarded >= 0),
  created_at  TEXT    NOT NULL
);

CREATE INDEX idx_app_results_user_app ON app_results (user_id, app_id, created_at);
CREATE INDEX idx_app_results_created_at ON app_results (created_at);

CREATE TABLE user_rewards (
  user_id     INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  reward_xp   INTEGER NOT NULL DEFAULT 0 CHECK (reward_xp >= 0),
  day         TEXT    NOT NULL DEFAULT '',
  day_xp      INTEGER NOT NULL DEFAULT 0 CHECK (day_xp >= 0),
  updated_at  TEXT    NOT NULL
);

-- 4. Copy back: parents before children, so every foreign key finds its user.
INSERT INTO users (id, username, pin_hash, role, language, created_at, updated_at)
  SELECT id, username, pin_hash, role, language, created_at, updated_at FROM _m0005_users;
INSERT INTO account_requests (id, username, pin_hash, language, created_at)
  SELECT id, username, pin_hash, language, created_at FROM _m0005_account_requests;
INSERT INTO sessions (token_hash, user_id, created_at, expires_at, refreshed_at)
  SELECT token_hash, user_id, created_at, expires_at, refreshed_at FROM _m0005_sessions;
INSERT INTO app_progress (user_id, app_id, schema_version, xp, level, data, updated_at)
  SELECT user_id, app_id, schema_version, xp, level, data, updated_at FROM _m0005_app_progress;
INSERT INTO app_results (id, user_id, app_id, result, xp_awarded, created_at)
  SELECT id, user_id, app_id, result, xp_awarded, created_at FROM _m0005_app_results;
INSERT INTO user_rewards (user_id, reward_xp, day, day_xp, updated_at)
  SELECT user_id, reward_xp, day, day_xp, updated_at FROM _m0005_user_rewards;

-- 5. Remove the backups.
DROP TABLE _m0005_user_rewards;
DROP TABLE _m0005_app_results;
DROP TABLE _m0005_app_progress;
DROP TABLE _m0005_sessions;
DROP TABLE _m0005_account_requests;
DROP TABLE _m0005_users;

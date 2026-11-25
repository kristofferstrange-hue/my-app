-- Migration number: 0002 	 core_schema
-- TASK-0005: core D1 schema from docs/architecture.md section 3 (and admin_setup_codes, ADR-0003).
--
-- Conventions
-- - Timestamps are ISO-8601 UTC text from `Date.prototype.toISOString()`
--   (e.g. 2026-11-25T09:17:00.000Z). Fixed width, so text comparison is time order.
-- - Usernames are stored lowercase: 3-20 characters [a-z0-9_-] (ADR-0001). The CHECK rejects
--   anything else, so a mixed-case insert fails instead of creating a near-duplicate.
-- - Every child row of a user has `ON DELETE CASCADE`. D1 enforces foreign keys by default.
-- - Migrations are additive; never edit this file after it has been applied anywhere.

CREATE TABLE users (
  id          INTEGER PRIMARY KEY,
  username    TEXT    NOT NULL UNIQUE
              CHECK (length(username) BETWEEN 3 AND 20
                     AND username = lower(username)
                     AND username NOT GLOB '*[^a-z0-9_-]*'),
  pin_hash    TEXT    NOT NULL CHECK (pin_hash LIKE 'pbkdf2-sha256$%'),
  role        TEXT    NOT NULL DEFAULT 'learner' CHECK (role IN ('learner', 'admin')),
  language    TEXT    NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'nb')),
  created_at  TEXT    NOT NULL,
  updated_at  TEXT    NOT NULL
);

CREATE INDEX idx_users_role ON users (role);

-- Pending account requests. A username must also be free in `users`; the repository enforces
-- that with a conditional insert (SQLite cannot express a cross-table UNIQUE).
CREATE TABLE account_requests (
  id          INTEGER PRIMARY KEY,
  username    TEXT    NOT NULL UNIQUE
              CHECK (length(username) BETWEEN 3 AND 20
                     AND username = lower(username)
                     AND username NOT GLOB '*[^a-z0-9_-]*'),
  pin_hash    TEXT    NOT NULL CHECK (pin_hash LIKE 'pbkdf2-sha256$%'),
  language    TEXT    NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'nb')),
  created_at  TEXT    NOT NULL
);

CREATE INDEX idx_account_requests_created_at ON account_requests (created_at);

-- Only sha256(token) as lowercase hex is stored, never the token itself (ADR-0001).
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

-- Failure counters for rate limiting (ADR-0001, ENH-0003). Keys: `u:<username>`,
-- `c:<hmac(ip+date)>`, `s:<client>` (setup codes), `r:<client>` (account requests).
-- Never a raw IP.
CREATE TABLE login_attempts (
  key           TEXT    PRIMARY KEY,
  count         INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
  window_start  TEXT    NOT NULL,
  locked_until  TEXT
);

CREATE INDEX idx_login_attempts_window_start ON login_attempts (window_start);

-- One row per user per learning app. `data` is app-specific JSON.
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

-- Append-only log of finished rounds. Purged after 180 days (planned cron).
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

-- One-time admin setup codes (ADR-0003, used by TASK-0013 / TASK-0010).
-- Only sha256 of the normalised code (upper case, no dashes) as lowercase hex is stored.
CREATE TABLE admin_setup_codes (
  code_hash   TEXT PRIMARY KEY
              CHECK (length(code_hash) = 64 AND code_hash NOT GLOB '*[^0-9a-f]*'),
  purpose     TEXT NOT NULL CHECK (purpose IN ('bootstrap', 'recovery')),
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL
);

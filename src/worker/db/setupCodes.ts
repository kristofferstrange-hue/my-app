import type { SetupCodePurpose } from '../../shared/setup-code';
import { type Language, isUniqueViolation, normalizeUsername, toIso } from './common';
import { USER_COLUMNS, type User, type UserRow, userFromRow } from './users';

/**
 * One-time admin setup codes (ADR-0003, TASK-0013). Table `admin_setup_codes` stores only
 * `code_hash` = lowercase hex sha256 of the normalised code (`hashSetupCode` in
 * src/shared/setup-code.ts). Codes are created by `scripts/admin-code.mjs` (and by tests with
 * `insertSetupCode`) and redeemed here.
 */

export interface SetupCode {
  codeHash: string;
  purpose: SetupCodePurpose;
  createdAt: string;
  expiresAt: string;
}

interface SetupCodeRow {
  code_hash: string;
  purpose: SetupCodePurpose;
  created_at: string;
  expires_at: string;
}

/** Inserts a code hash (tests and local fixtures; the pipeline uses scripts/admin-code.mjs). */
export async function insertSetupCode(
  db: D1Database,
  input: { codeHash: string; purpose: SetupCodePurpose; expiresAt: Date },
  now = new Date(),
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO admin_setup_codes (code_hash, purpose, created_at, expires_at)
       VALUES (?, ?, ?, ?)`,
    )
    .bind(input.codeHash, input.purpose, toIso(now), toIso(input.expiresAt))
    .run();
}

/** The code with this hash if it has not expired at `now`, otherwise null. */
export async function findLiveSetupCode(
  db: D1Database,
  codeHash: string,
  now = new Date(),
): Promise<SetupCode | null> {
  const row = await db
    .prepare(
      `SELECT code_hash, purpose, created_at, expires_at FROM admin_setup_codes
       WHERE code_hash = ? AND expires_at > ?`,
    )
    .bind(codeHash, toIso(now))
    .first<SetupCodeRow>();
  return row
    ? {
        codeHash: row.code_hash,
        purpose: row.purpose,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
      }
    : null;
}

export interface BootstrapRedeem {
  codeHash: string;
  username: string;
  /** Already hashed with `hashPin` in the Worker: the pepper never leaves it. */
  pinHash: string;
  language?: Language;
}

export type BootstrapResult =
  { status: 'created'; user: User } | { status: 'invalid' } | { status: 'username-taken' };

/**
 * Redeems a bootstrap code: creates the first admin and deletes the code, in ONE D1 batch
 * (one transaction), so two parallel redeems cannot both create an admin (ADR-0003).
 *
 * 1. Conditional insert: only if the code is live and `bootstrap`, NO admin exists yet, and no
 *    pending account request uses the username. A username used by a user fails the UNIQUE
 *    constraint, which rolls the whole batch back.
 * 2. The code delete, only if statement 1 inserted our row (matched by the fresh, randomly
 *    salted PIN hash), so a failed redeem changes nothing.
 *
 * `invalid` covers a wrong, expired or used code, a code of another purpose, and an admin that
 * already exists. These are deliberately indistinguishable.
 */
export async function redeemBootstrapCode(
  db: D1Database,
  input: BootstrapRedeem,
  now = new Date(),
): Promise<BootstrapResult> {
  const username = normalizeUsername(input.username);
  const ts = toIso(now);
  let insert: D1Result<UserRow> | undefined;
  try {
    [insert] = await db.batch<UserRow>([
      db
        .prepare(
          `INSERT INTO users (username, pin_hash, role, language, created_at, updated_at)
           SELECT ?1, ?2, 'admin', ?3, ?4, ?4
           WHERE EXISTS (SELECT 1 FROM admin_setup_codes
                         WHERE code_hash = ?5 AND purpose = 'bootstrap' AND expires_at > ?4)
             AND NOT EXISTS (SELECT 1 FROM users WHERE role = 'admin')
             AND NOT EXISTS (SELECT 1 FROM account_requests WHERE username = ?1)
           RETURNING ${USER_COLUMNS}`,
        )
        .bind(username, input.pinHash, input.language ?? 'en', ts, input.codeHash),
      db
        .prepare(
          `DELETE FROM admin_setup_codes
           WHERE code_hash = ?1
             AND EXISTS (SELECT 1 FROM users
                         WHERE username = ?2 AND pin_hash = ?3 AND role = 'admin')`,
        )
        .bind(input.codeHash, username, input.pinHash),
    ]);
  } catch (err) {
    // Only reachable when the WHERE held (live code, zero admins): the name is a user's.
    if (isUniqueViolation(err)) return { status: 'username-taken' };
    throw err;
  }

  const row = insert?.results[0];
  if (row) return { status: 'created', user: userFromRow(row) };

  // Nothing inserted. Tell "the username is a pending request's" apart from an invalid code,
  // but only when the code would otherwise have worked (so this reveals nothing to a guesser).
  const check = await db
    .prepare(
      `SELECT (EXISTS (SELECT 1 FROM admin_setup_codes
                       WHERE code_hash = ?1 AND purpose = 'bootstrap' AND expires_at > ?2)
               AND NOT EXISTS (SELECT 1 FROM users WHERE role = 'admin')) AS valid,
              EXISTS (SELECT 1 FROM account_requests WHERE username = ?3) AS requested`,
    )
    .bind(input.codeHash, ts, username)
    .first<{ valid: number; requested: number }>();
  if (check?.valid === 1 && check.requested === 1) return { status: 'username-taken' };
  return { status: 'invalid' };
}

export type RecoveryRedeem = BootstrapRedeem;

export type RecoveryResult =
  | { status: 'reset'; user: User }
  | { status: 'created'; user: User }
  | { status: 'invalid' }
  | { status: 'username-taken' };

/**
 * Redeems a recovery code (ADR-0003, TASK-0010) in ONE D1 batch (one transaction):
 *
 * - username of an existing ADMIN: replaces that admin's `pin_hash`, deletes ALL their sessions,
 *   clears the username's login lock (`u:<username>`) and deletes the code. The admin's language
 *   and everything else stay as they were.
 * - username that is free (no user, no pending account request): creates a new admin and
 *   deletes the code.
 * - username of a LEARNER: nothing changes (`invalid`). Recovery never promotes or changes
 *   learners.
 *
 * Statements 1 and 2 are mutually exclusive (2 needs the username to be unused, 1 needs it to be
 * an admin's). Statements 3 to 5 only act when 1 or 2 wrote OUR row, matched by the fresh,
 * randomly salted PIN hash, so a failed or losing redeem changes nothing. Two parallel redeems
 * of one code run one after the other; the second finds no live code in 1 and 2.
 *
 * `invalid` covers a wrong, expired or used code, a code of another purpose, and a learner's
 * username. These are deliberately indistinguishable.
 */
export async function redeemRecoveryCode(
  db: D1Database,
  input: RecoveryRedeem,
  now = new Date(),
): Promise<RecoveryResult> {
  const username = normalizeUsername(input.username);
  const ts = toIso(now);
  // ?1 username, ?2 new pin_hash, ?3 code_hash, ?4 now (in every statement that uses them).
  const liveCode = `EXISTS (SELECT 1 FROM admin_setup_codes
                            WHERE code_hash = ?3 AND purpose = 'recovery' AND expires_at > ?4)`;
  const ours = `SELECT id FROM users WHERE username = ?1 AND pin_hash = ?2 AND role = 'admin'`;

  let update: D1Result<UserRow> | undefined;
  let insert: D1Result<UserRow> | undefined;
  try {
    [update, insert] = await db.batch<UserRow>([
      db
        .prepare(
          `UPDATE users SET pin_hash = ?2, updated_at = ?4
           WHERE username = ?1 AND role = 'admin' AND ${liveCode}
           RETURNING ${USER_COLUMNS}`,
        )
        .bind(username, input.pinHash, input.codeHash, ts),
      db
        .prepare(
          `INSERT INTO users (username, pin_hash, role, language, created_at, updated_at)
           SELECT ?1, ?2, 'admin', ?5, ?4, ?4
           WHERE ${liveCode}
             AND NOT EXISTS (SELECT 1 FROM users WHERE username = ?1)
             AND NOT EXISTS (SELECT 1 FROM account_requests WHERE username = ?1)
           RETURNING ${USER_COLUMNS}`,
        )
        .bind(username, input.pinHash, input.codeHash, ts, input.language ?? 'en'),
      db.prepare(`DELETE FROM sessions WHERE user_id IN (${ours})`).bind(username, input.pinHash),
      db
        .prepare(`DELETE FROM login_attempts WHERE key = 'u:' || ?1 AND EXISTS (${ours})`)
        .bind(username, input.pinHash),
      db
        .prepare(`DELETE FROM admin_setup_codes WHERE code_hash = ?3 AND EXISTS (${ours})`)
        .bind(username, input.pinHash, input.codeHash),
    ]);
  } catch (err) {
    // A user with this name appeared after statement 2's NOT EXISTS was checked elsewhere.
    if (isUniqueViolation(err)) return { status: 'username-taken' };
    throw err;
  }

  const reset = update?.results[0];
  if (reset) return { status: 'reset', user: userFromRow(reset) };
  const created = insert?.results[0];
  if (created) return { status: 'created', user: userFromRow(created) };

  // Nothing written. Tell "the username is a pending request's" apart from an invalid code, but
  // only when the code would otherwise have worked (so this reveals nothing to a guesser).
  const check = await db
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM admin_setup_codes
                      WHERE code_hash = ?1 AND purpose = 'recovery' AND expires_at > ?2) AS valid,
              EXISTS (SELECT 1 FROM users WHERE username = ?3) AS taken,
              EXISTS (SELECT 1 FROM account_requests WHERE username = ?3) AS requested`,
    )
    .bind(input.codeHash, ts, username)
    .first<{ valid: number; taken: number; requested: number }>();
  if (check?.valid === 1 && check.taken === 0 && check.requested === 1) {
    return { status: 'username-taken' };
  }
  return { status: 'invalid' };
}

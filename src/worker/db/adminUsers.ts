import { type Language, type Role, isUniqueViolation, normalizeUsername, toIso } from './common';
import { USER_COLUMNS, type User, type UserRow, findUserById, userFromRow } from './users';

/**
 * Admin user management (ENH-0008): the list with lock state, edit, delete, unlock.
 *
 * Every guarded change is ONE D1 batch whose writes carry their own conditions, so two admins
 * acting at the same time can never remove the last admin or leave a half-done PIN reset:
 * - the "last admin" check sits in the WHERE of the same UPDATE/DELETE that changes the role;
 * - the session and lock deletes after a PIN change only act when the row holds our freshly
 *   salted hash, i.e. when the UPDATE really happened (same pattern as setupCodes.ts).
 *
 * The login lock keys are `u:<username>` (15 minutes) and `d:<username>` (daily cap, BUG-0038),
 * see src/worker/auth/rate-limit.ts. `login_attempts` has no foreign key, so renames and deletes
 * clear them by hand. "Locked" means either key is locked; the later end is shown.
 */

/** `u:<username>`, same as `usernameKey` in rate-limit.ts (kept here so the db layer stands alone). */
export function lockKey(username: string): string {
  return `u:${normalizeUsername(username)}`;
}

/** `d:<username>`, same as `dailyUsernameKey` in rate-limit.ts (BUG-0038). */
export function dailyLockKey(username: string): string {
  return `d:${normalizeUsername(username)}`;
}

/** Both sign-in lock keys of a username: Unlock, PIN reset, rename and delete clear all of them. */
export function lockKeys(username: string): [string, string] {
  return [lockKey(username), dailyLockKey(username)];
}

export interface UserWithLock {
  user: User;
  /** End of the sign-in lock (ISO 8601 UTC) when locked at `now`, else null. */
  lockedUntil: string | null;
}

type RowWithLock = UserRow & { locked_until: string | null };

const SELECT_WITH_LOCK = `SELECT ${USER_COLUMNS.split(', ')
  .map((col) => `users.${col}`)
  .join(', ')},
  (SELECT MAX(locked_until) FROM login_attempts
     WHERE key IN ('u:' || users.username, 'd:' || users.username)
       AND locked_until > ?1) AS locked_until
  FROM users`;

function withLock(row: RowWithLock): UserWithLock {
  return { user: userFromRow(row), lockedUntil: row.locked_until };
}

/** Every user sorted by username, each with their current sign-in lock. */
export async function listUsersWithLocks(db: D1Database, now: Date): Promise<UserWithLock[]> {
  const { results } = await db
    .prepare(`${SELECT_WITH_LOCK} ORDER BY users.username`)
    .bind(toIso(now))
    .all<RowWithLock>();
  return results.map(withLock);
}

export async function findUserWithLock(
  db: D1Database,
  id: number,
  now: Date,
): Promise<UserWithLock | null> {
  const row = await db
    .prepare(`${SELECT_WITH_LOCK} WHERE users.id = ?2`)
    .bind(toIso(now), id)
    .first<RowWithLock>();
  return row ? withLock(row) : null;
}

export interface UserPatch {
  /** Lowercased by the caller's validator; normalised again here. */
  username?: string;
  pinHash?: string;
  role?: Role;
  language?: Language;
}

export type AdminChangeResult =
  { ok: true } | { ok: false; reason: 'NOT_FOUND' | 'USERNAME_TAKEN' | 'LAST_ADMIN' | 'CONFLICT' };

/**
 * Applies an admin edit in one batch:
 * 1. UPDATE the given columns, only if the new username is not a pending account request,
 *    the change does not demote the last admin, and a promotion comes with a new PIN.
 * 2. With a new PIN: delete ALL the user's sessions and clear their login lock.
 * 3. With a new username: clear the lock of the old name (it would otherwise linger).
 *
 * `current` is the row the route read before (for the old username).
 */
export async function updateUserAsAdmin(
  db: D1Database,
  current: User,
  patch: UserPatch,
  now = new Date(),
): Promise<AdminChangeResult> {
  const id = current.id;
  const username = patch.username === undefined ? null : normalizeUsername(patch.username);
  const pinHash = patch.pinHash ?? null;
  const role = patch.role ?? null;
  const language = patch.language ?? null;

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `UPDATE users SET
           username   = COALESCE(?2, username),
           pin_hash   = COALESCE(?3, pin_hash),
           role       = COALESCE(?4, role),
           language   = COALESCE(?5, language),
           updated_at = ?6
         WHERE id = ?1
           AND (?2 IS NULL OR ?2 = username
                OR NOT EXISTS (SELECT 1 FROM account_requests WHERE username = ?2))
           AND (?4 IS NULL OR ?4 = 'admin' OR role <> 'admin'
                OR (SELECT COUNT(*) FROM users WHERE role = 'admin') > 1)
           AND (?4 IS NULL OR ?4 <> 'admin' OR role = 'admin' OR ?3 IS NOT NULL)`,
      )
      .bind(id, username, pinHash, role, language, toIso(now)),
  ];
  if (pinHash !== null) {
    statements.push(
      db
        .prepare(
          `DELETE FROM sessions WHERE user_id = ?1
             AND EXISTS (SELECT 1 FROM users WHERE id = ?1 AND pin_hash = ?2)`,
        )
        .bind(id, pinHash),
      db
        .prepare(
          `DELETE FROM login_attempts
             WHERE key IN (SELECT 'u:' || username FROM users WHERE id = ?1 AND pin_hash = ?2
                           UNION ALL
                           SELECT 'd:' || username FROM users WHERE id = ?1 AND pin_hash = ?2)`,
        )
        .bind(id, pinHash),
    );
  }
  if (username !== null && username !== current.username) {
    statements.push(
      db
        .prepare(
          `DELETE FROM login_attempts WHERE key IN (?3, ?4)
             AND EXISTS (SELECT 1 FROM users WHERE id = ?1 AND username = ?2)`,
        )
        .bind(id, username, ...lockKeys(current.username)),
    );
  }

  let changes: number;
  try {
    const [update] = await db.batch(statements);
    changes = update?.meta.changes ?? 0;
  } catch (err) {
    if (isUniqueViolation(err)) return { ok: false, reason: 'USERNAME_TAKEN' };
    throw err;
  }
  if (changes > 0) return { ok: true };

  // Nothing changed: find out which condition refused it.
  const now2 = await findUserById(db, id);
  if (!now2) return { ok: false, reason: 'NOT_FOUND' };
  if (username !== null && username !== now2.username) {
    const pending = await db
      .prepare('SELECT 1 AS x FROM account_requests WHERE username = ?')
      .bind(username)
      .first();
    if (pending) return { ok: false, reason: 'USERNAME_TAKEN' };
  }
  if (role === 'learner' && now2.role === 'admin') return { ok: false, reason: 'LAST_ADMIN' };
  return { ok: false, reason: 'CONFLICT' };
}

/**
 * Deletes a user unless they are the last admin. Sessions, progress and results go with the
 * row (ON DELETE CASCADE); the login locks of their name are cleared in the same batch.
 * The route refuses self-deletion before calling this; `actorId` guards it here as well.
 */
export async function deleteUserAsAdmin(
  db: D1Database,
  target: User,
  actorId: number,
): Promise<AdminChangeResult> {
  const [del] = await db.batch([
    db
      .prepare(
        `DELETE FROM users WHERE id = ?1 AND id <> ?2
           AND (role <> 'admin' OR (SELECT COUNT(*) FROM users WHERE role = 'admin') > 1)`,
      )
      .bind(target.id, actorId),
    // ENH-0057: also the "Tell us" counter `f:<id>`, and (ENH-0024) the game results counter
    // `p:<id>`: SQLite may give a deleted user's id to the next new user, who must not inherit
    // the lock.
    db
      .prepare(
        `DELETE FROM login_attempts WHERE key IN (?2, ?3, ?4, ?5)
           AND NOT EXISTS (SELECT 1 FROM users WHERE id = ?1)`,
      )
      .bind(target.id, ...lockKeys(target.username), `f:${target.id}`, `p:${target.id}`),
  ]);
  if ((del?.meta.changes ?? 0) > 0) return { ok: true };
  const still = await findUserById(db, target.id);
  if (!still) return { ok: false, reason: 'NOT_FOUND' };
  return { ok: false, reason: 'LAST_ADMIN' };
}

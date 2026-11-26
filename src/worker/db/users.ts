import {
  type Language,
  type Role,
  UsernameTakenError,
  isUniqueViolation,
  normalizeUsername,
  toIso,
} from './common';

/** A user row including the PIN hash. Never send this to the browser; use `toPublicUser`. */
export interface User {
  id: number;
  username: string;
  pinHash: string;
  role: Role;
  language: Language;
  createdAt: string;
  updatedAt: string;
}

/** The safe subset of a user for API responses (no PIN hash). */
export type PublicUser = Omit<User, 'pinHash' | 'updatedAt'>;

export interface UserRow {
  id: number;
  username: string;
  pin_hash: string;
  role: Role;
  language: Language;
  created_at: string;
  updated_at: string;
}

export const USER_COLUMNS = 'id, username, pin_hash, role, language, created_at, updated_at';

export function userFromRow(row: UserRow): User {
  return {
    id: row.id,
    username: row.username,
    pinHash: row.pin_hash,
    role: row.role,
    language: row.language,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    language: user.language,
    createdAt: user.createdAt,
  };
}

export interface NewUser {
  username: string;
  pinHash: string;
  role?: Role;
  language?: Language;
}

/**
 * Inserts a user. The username is lowercased. Throws `UsernameTakenError` if the username is
 * used by another user (any case) or by a pending account request.
 */
export async function createUser(db: D1Database, input: NewUser, now = new Date()): Promise<User> {
  const username = normalizeUsername(input.username);
  const ts = toIso(now);
  let row: UserRow | null;
  try {
    row = await db
      .prepare(
        `INSERT INTO users (username, pin_hash, role, language, created_at, updated_at)
         SELECT ?1, ?2, ?3, ?4, ?5, ?5
         WHERE NOT EXISTS (SELECT 1 FROM account_requests WHERE username = ?1)
         RETURNING ${USER_COLUMNS}`,
      )
      .bind(username, input.pinHash, input.role ?? 'learner', input.language ?? 'en', ts)
      .first<UserRow>();
  } catch (err) {
    if (isUniqueViolation(err)) throw new UsernameTakenError(username);
    throw err;
  }
  if (!row) throw new UsernameTakenError(username);
  return userFromRow(row);
}

export async function findUserById(db: D1Database, id: number): Promise<User | null> {
  const row = await db
    .prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`)
    .bind(id)
    .first<UserRow>();
  return row ? userFromRow(row) : null;
}

/** Case-insensitive lookup (the input is lowercased; stored usernames are lowercase). */
export async function findUserByUsername(db: D1Database, username: string): Promise<User | null> {
  const row = await db
    .prepare(`SELECT ${USER_COLUMNS} FROM users WHERE username = ?`)
    .bind(normalizeUsername(username))
    .first<UserRow>();
  return row ? userFromRow(row) : null;
}

/** All users sorted by username. */
export async function listUsers(db: D1Database): Promise<User[]> {
  const { results } = await db
    .prepare(`SELECT ${USER_COLUMNS} FROM users ORDER BY username`)
    .all<UserRow>();
  return results.map(userFromRow);
}

export async function countAdmins(db: D1Database): Promise<number> {
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM users WHERE role = 'admin'`)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

/** True if a user or a pending account request already uses this username (any case). */
export async function isUsernameTaken(db: D1Database, username: string): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM users WHERE username = ?1)
           OR EXISTS (SELECT 1 FROM account_requests WHERE username = ?1) AS taken`,
    )
    .bind(normalizeUsername(username))
    .first<{ taken: number }>();
  return row?.taken === 1;
}

/**
 * Replaces a user's PIN hash and deletes all of their sessions in one batch (ADR-0001:
 * changing a PIN signs the user out everywhere). Returns false if the user does not exist.
 */
export async function updateUserPin(
  db: D1Database,
  id: number,
  pinHash: string,
  now = new Date(),
): Promise<boolean> {
  const [update] = await db.batch([
    db
      .prepare('UPDATE users SET pin_hash = ?, updated_at = ? WHERE id = ?')
      .bind(pinHash, toIso(now), id),
    db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
  ]);
  return (update?.meta.changes ?? 0) > 0;
}

/**
 * Upgrades a stored PIN hash to a new one for the SAME PIN (rehash at a higher iteration count
 * after a successful login, ENH-0002). Unlike `updateUserPin` it keeps the user's sessions.
 * Only applies if the stored hash is still `oldHash`, so it never overwrites a PIN that an
 * admin changed in the meantime. Returns true if the row was updated.
 */
export async function rehashUserPin(
  db: D1Database,
  id: number,
  oldHash: string,
  newHash: string,
  now = new Date(),
): Promise<boolean> {
  const res = await db
    .prepare('UPDATE users SET pin_hash = ?, updated_at = ? WHERE id = ? AND pin_hash = ?')
    .bind(newHash, toIso(now), id, oldHash)
    .run();
  return res.meta.changes > 0;
}

export async function updateUserLanguage(
  db: D1Database,
  id: number,
  language: Language,
  now = new Date(),
): Promise<boolean> {
  const res = await db
    .prepare('UPDATE users SET language = ?, updated_at = ? WHERE id = ?')
    .bind(language, toIso(now), id)
    .run();
  return res.meta.changes > 0;
}

/** Deletes a user; sessions, progress and results go with it (ON DELETE CASCADE). */
export async function deleteUser(db: D1Database, id: number): Promise<boolean> {
  const res = await db.prepare('DELETE FROM users WHERE id = ?').bind(id).run();
  return res.meta.changes > 0;
}

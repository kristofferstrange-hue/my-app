import { toIso } from './common';
import type { User } from './users';

/**
 * Session rows. Callers pass `tokenHash` = lowercase hex sha256 of the cookie token; the token
 * itself is never stored (ADR-0001). Token generation and hashing live in the auth layer.
 */
export interface Session {
  tokenHash: string;
  userId: number;
  createdAt: string;
  expiresAt: string;
  refreshedAt: string;
}

interface SessionRow {
  token_hash: string;
  user_id: number;
  created_at: string;
  expires_at: string;
  refreshed_at: string;
}

function fromRow(row: SessionRow): Session {
  return {
    tokenHash: row.token_hash,
    userId: row.user_id,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    refreshedAt: row.refreshed_at,
  };
}

export async function createSession(
  db: D1Database,
  input: { tokenHash: string; userId: number; expiresAt: Date },
  now = new Date(),
): Promise<Session> {
  const ts = toIso(now);
  const row = await db
    .prepare(
      `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, refreshed_at)
       VALUES (?1, ?2, ?3, ?4, ?3)
       RETURNING token_hash, user_id, created_at, expires_at, refreshed_at`,
    )
    .bind(input.tokenHash, input.userId, ts, toIso(input.expiresAt))
    .first<SessionRow>();
  if (!row) throw new Error('session insert returned no row');
  return fromRow(row);
}

/** Returns the session and its user if the session exists and has not expired at `now`. */
export async function findValidSession(
  db: D1Database,
  tokenHash: string,
  now = new Date(),
): Promise<{ session: Session; user: User } | null> {
  const row = await db
    .prepare(
      `SELECT s.token_hash, s.user_id, s.created_at, s.expires_at, s.refreshed_at,
              u.username, u.pin_hash, u.role, u.language,
              u.created_at AS user_created_at, u.updated_at AS user_updated_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .bind(tokenHash, toIso(now))
    .first<
      SessionRow & {
        username: string;
        pin_hash: string;
        role: User['role'];
        language: User['language'];
        user_created_at: string;
        user_updated_at: string;
      }
    >();
  if (!row) return null;
  return {
    session: fromRow(row),
    user: {
      id: row.user_id,
      username: row.username,
      pinHash: row.pin_hash,
      role: row.role,
      language: row.language,
      createdAt: row.user_created_at,
      updatedAt: row.user_updated_at,
    },
  };
}

/** Sliding expiry: moves `expires_at` and stamps `refreshed_at`. The caller decides when. */
export async function refreshSession(
  db: D1Database,
  tokenHash: string,
  expiresAt: Date,
  now = new Date(),
): Promise<boolean> {
  const res = await db
    .prepare('UPDATE sessions SET expires_at = ?, refreshed_at = ? WHERE token_hash = ?')
    .bind(toIso(expiresAt), toIso(now), tokenHash)
    .run();
  return res.meta.changes > 0;
}

export async function deleteSession(db: D1Database, tokenHash: string): Promise<boolean> {
  const res = await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
  return res.meta.changes > 0;
}

/** Signs a user out everywhere. Returns the number of sessions deleted. */
export async function deleteSessionsForUser(db: D1Database, userId: number): Promise<number> {
  const res = await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId).run();
  return res.meta.changes;
}

export async function purgeExpiredSessions(db: D1Database, now = new Date()): Promise<number> {
  const res = await db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(toIso(now)).run();
  return res.meta.changes;
}

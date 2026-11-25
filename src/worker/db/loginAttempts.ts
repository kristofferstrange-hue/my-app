import { toIso } from './common';

/**
 * Fixed-window failure counters for rate limiting (ADR-0001). This module only stores and
 * counts; which keys to use and what limits apply is decided by the auth layer (ENH-0003),
 * e.g. `u:<username>` 5 per 15 min, `c:<client hmac>` 20 per 15 min, `s:<client>` for setup codes.
 * Keys must never contain a raw IP.
 */
export interface AttemptPolicy {
  /** Failures within one window that trigger a lock (the lock starts at the `limit`-th failure). */
  limit: number;
  /** Window length. A failure after the window has passed starts a new window with count 1. */
  windowMs: number;
  /** How long the key stays locked once `limit` is reached. A failure while locked does not extend it. */
  lockMs: number;
}

export interface AttemptState {
  key: string;
  count: number;
  windowStart: string;
  lockedUntil: string | null;
}

interface AttemptRow {
  key: string;
  count: number;
  window_start: string;
  locked_until: string | null;
}

/** Rows whose window started this long ago (and that are not locked) are purged on write. */
export const ATTEMPT_RETENTION_MS = 24 * 60 * 60 * 1000;

function fromRow(row: AttemptRow): AttemptState {
  return {
    key: row.key,
    count: row.count,
    windowStart: row.window_start,
    lockedUntil: row.locked_until,
  };
}

export async function getAttempts(db: D1Database, key: string): Promise<AttemptState | null> {
  const row = await db
    .prepare('SELECT key, count, window_start, locked_until FROM login_attempts WHERE key = ?')
    .bind(key)
    .first<AttemptRow>();
  return row ? fromRow(row) : null;
}

/** Returns the lock end if `state` is locked at `now`, otherwise null. */
export function lockedUntil(state: AttemptState | null, now = new Date()): Date | null {
  if (!state?.lockedUntil) return null;
  const until = new Date(state.lockedUntil);
  return until.getTime() > now.getTime() ? until : null;
}

/**
 * Records one failure for `key` atomically (single UPSERT) and returns the new state.
 * In the same batch it purges rows older than 24 h that are not locked ("purged on write").
 */
export async function recordFailure(
  db: D1Database,
  key: string,
  policy: AttemptPolicy,
  now = new Date(),
): Promise<AttemptState> {
  const nowIso = toIso(now);
  const windowCutoff = toIso(new Date(now.getTime() - policy.windowMs));
  const lockUntil = toIso(new Date(now.getTime() + policy.lockMs));
  const [, upsert] = await db.batch<AttemptRow>([
    purgeStatement(db, now),
    db
      .prepare(
        `INSERT INTO login_attempts (key, count, window_start, locked_until)
         VALUES (?1, 1, ?2, CASE WHEN 1 >= ?4 THEN ?5 END)
         ON CONFLICT (key) DO UPDATE SET
           count = CASE WHEN window_start <= ?3 THEN 1 ELSE count + 1 END,
           window_start = CASE WHEN window_start <= ?3 THEN ?2 ELSE window_start END,
           locked_until = CASE
             WHEN locked_until > ?2 THEN locked_until
             WHEN (CASE WHEN window_start <= ?3 THEN 1 ELSE count + 1 END) >= ?4 THEN ?5
             ELSE NULL
           END
         RETURNING key, count, window_start, locked_until`,
      )
      .bind(key, nowIso, windowCutoff, policy.limit, lockUntil),
  ]);
  const row = upsert?.results[0];
  if (!row) throw new Error('login_attempts upsert returned no row');
  return fromRow(row);
}

/** Forgets all failures for `key` (e.g. after a successful login or a PIN reset). */
export async function clearAttempts(db: D1Database, key: string): Promise<void> {
  await db.prepare('DELETE FROM login_attempts WHERE key = ?').bind(key).run();
}

/** Deletes rows older than 24 h that are not currently locked. Returns the number deleted. */
export async function purgeStaleAttempts(db: D1Database, now = new Date()): Promise<number> {
  const res = await purgeStatement(db, now).run();
  return res.meta.changes;
}

function purgeStatement(db: D1Database, now: Date): D1PreparedStatement {
  return db
    .prepare(
      `DELETE FROM login_attempts
       WHERE window_start < ?1 AND (locked_until IS NULL OR locked_until <= ?2)`,
    )
    .bind(toIso(new Date(now.getTime() - ATTEMPT_RETENTION_MS)), toIso(now));
}

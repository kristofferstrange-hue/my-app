import {
  type Language,
  UsernameTakenError,
  isUniqueViolation,
  normalizeUsername,
  toIso,
} from './common';

/** A pending account request. `pinHash` is hashed at submit time (ADR-0001). */
export interface AccountRequest {
  id: number;
  username: string;
  pinHash: string;
  language: Language;
  createdAt: string;
}

interface AccountRequestRow {
  id: number;
  username: string;
  pin_hash: string;
  language: Language;
  created_at: string;
}

const COLUMNS = 'id, username, pin_hash, language, created_at';

function fromRow(row: AccountRequestRow): AccountRequest {
  return {
    id: row.id,
    username: row.username,
    pinHash: row.pin_hash,
    language: row.language,
    createdAt: row.created_at,
  };
}

/**
 * Inserts a pending request. Throws `UsernameTakenError` if the username is used by a user or
 * by another pending request (any case). Limits (3/client/hour, 20 pending) are the caller's job.
 */
export async function createAccountRequest(
  db: D1Database,
  input: { username: string; pinHash: string; language?: Language },
  now = new Date(),
): Promise<AccountRequest> {
  const username = normalizeUsername(input.username);
  let row: AccountRequestRow | null;
  try {
    row = await db
      .prepare(
        `INSERT INTO account_requests (username, pin_hash, language, created_at)
         SELECT ?1, ?2, ?3, ?4
         WHERE NOT EXISTS (SELECT 1 FROM users WHERE username = ?1)
         RETURNING ${COLUMNS}`,
      )
      .bind(username, input.pinHash, input.language ?? 'en', toIso(now))
      .first<AccountRequestRow>();
  } catch (err) {
    if (isUniqueViolation(err)) throw new UsernameTakenError(username);
    throw err;
  }
  if (!row) throw new UsernameTakenError(username);
  return fromRow(row);
}

export async function findAccountRequestById(
  db: D1Database,
  id: number,
): Promise<AccountRequest | null> {
  const row = await db
    .prepare(`SELECT ${COLUMNS} FROM account_requests WHERE id = ?`)
    .bind(id)
    .first<AccountRequestRow>();
  return row ? fromRow(row) : null;
}

/** Pending requests, oldest first. */
export async function listAccountRequests(db: D1Database): Promise<AccountRequest[]> {
  const { results } = await db
    .prepare(`SELECT ${COLUMNS} FROM account_requests ORDER BY created_at, id`)
    .all<AccountRequestRow>();
  return results.map(fromRow);
}

export async function countAccountRequests(db: D1Database): Promise<number> {
  const row = await db.prepare('SELECT COUNT(*) AS n FROM account_requests').first<{ n: number }>();
  return row?.n ?? 0;
}

export async function deleteAccountRequest(db: D1Database, id: number): Promise<boolean> {
  const res = await db.prepare('DELETE FROM account_requests WHERE id = ?').bind(id).run();
  return res.meta.changes > 0;
}

/** Deletes requests created before `cutoff` (ADR-0001: requests expire after 30 days). */
export async function purgeAccountRequestsBefore(db: D1Database, cutoff: Date): Promise<number> {
  const res = await db
    .prepare('DELETE FROM account_requests WHERE created_at < ?')
    .bind(toIso(cutoff))
    .run();
  return res.meta.changes;
}

/** Pending requests created at or after `since`, oldest first (expired ones are never shown). */
export async function listAccountRequestsSince(
  db: D1Database,
  since: Date,
): Promise<AccountRequest[]> {
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNS} FROM account_requests WHERE created_at >= ? ORDER BY created_at, id`,
    )
    .bind(toIso(since))
    .all<AccountRequestRow>();
  return results.map(fromRow);
}

export type ApproveResult =
  { ok: true; userId: number } | { ok: false; reason: 'NOT_FOUND' | 'USERNAME_TAKEN' };

/**
 * Turns request `id` into a learner with the stored username, PIN hash and language (ENH-0009).
 * ONE batch, so one transaction: the INSERT copies the row only if the request exists, is not
 * older than `since`, and no user has the name; the DELETE removes the request only if a user
 * with exactly that name and hash now exists (i.e. the insert happened). No half state.
 * `users.createUser` is not used: it refuses names held by a request, which this one is.
 */
export async function approveAccountRequest(
  db: D1Database,
  id: number,
  since: Date,
  now = new Date(),
): Promise<ApproveResult> {
  const ts = toIso(now);
  const [insert] = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO users (username, pin_hash, role, language, created_at, updated_at)
         SELECT r.username, r.pin_hash, 'learner', r.language, ?2, ?2
         FROM account_requests r
         WHERE r.id = ?1 AND r.created_at >= ?3
           AND NOT EXISTS (SELECT 1 FROM users u WHERE u.username = r.username)
         RETURNING id`,
      )
      .bind(id, ts, toIso(since)),
    db
      .prepare(
        `DELETE FROM account_requests
         WHERE id = ?1 AND EXISTS (
           SELECT 1 FROM users u
           WHERE u.username = account_requests.username
             AND u.pin_hash = account_requests.pin_hash
         )`,
      )
      .bind(id),
  ]);
  const userId = insert?.results[0]?.id;
  if (userId !== undefined) return { ok: true, userId };
  const request = await findAccountRequestById(db, id);
  if (!request || request.createdAt < toIso(since)) return { ok: false, reason: 'NOT_FOUND' };
  return { ok: false, reason: 'USERNAME_TAKEN' };
}

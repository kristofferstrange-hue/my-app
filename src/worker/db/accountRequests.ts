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

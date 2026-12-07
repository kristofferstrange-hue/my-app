import { toIso } from './common';

/**
 * Per-user, per-app progress and the append-only results log (docs/architecture.md section 4).
 * `data` and `result` are app-specific JSON; validation (resultSchema) and scoring (applyResult)
 * happen before these functions are called.
 */
export interface StoredProgress<Data = unknown> {
  userId: number;
  appId: string;
  schemaVersion: number;
  xp: number;
  level: number;
  data: Data;
  updatedAt: string;
}

export interface StoredResult<Result = unknown> {
  id: number;
  userId: number;
  appId: string;
  result: Result;
  xpAwarded: number;
  createdAt: string;
}

interface ProgressRow {
  user_id: number;
  app_id: string;
  schema_version: number;
  xp: number;
  level: number;
  data: string;
  updated_at: string;
}

interface ResultRow {
  id: number;
  user_id: number;
  app_id: string;
  result: string;
  xp_awarded: number;
  created_at: string;
}

const PROGRESS_COLUMNS = 'user_id, app_id, schema_version, xp, level, data, updated_at';

function progressFromRow<Data>(row: ProgressRow): StoredProgress<Data> {
  return {
    userId: row.user_id,
    appId: row.app_id,
    schemaVersion: row.schema_version,
    xp: row.xp,
    level: row.level,
    data: JSON.parse(row.data) as Data,
    updatedAt: row.updated_at,
  };
}

function resultFromRow<Result>(row: ResultRow): StoredResult<Result> {
  return {
    id: row.id,
    userId: row.user_id,
    appId: row.app_id,
    result: JSON.parse(row.result) as Result,
    xpAwarded: row.xp_awarded,
    createdAt: row.created_at,
  };
}

export async function getProgress<Data = unknown>(
  db: D1Database,
  userId: number,
  appId: string,
): Promise<StoredProgress<Data> | null> {
  const row = await db
    .prepare(`SELECT ${PROGRESS_COLUMNS} FROM app_progress WHERE user_id = ? AND app_id = ?`)
    .bind(userId, appId)
    .first<ProgressRow>();
  return row ? progressFromRow<Data>(row) : null;
}

/** All progress rows of a user, sorted by app id (for the landing page summary). */
export async function listProgressForUser(
  db: D1Database,
  userId: number,
): Promise<StoredProgress[]> {
  const { results } = await db
    .prepare(`SELECT ${PROGRESS_COLUMNS} FROM app_progress WHERE user_id = ? ORDER BY app_id`)
    .bind(userId)
    .all<ProgressRow>();
  return results.map((row) => progressFromRow(row));
}

export interface SaveResultInput<Data, Result> {
  userId: number;
  appId: string;
  schemaVersion: number;
  /** The new progress computed by the app's `applyResult`. */
  progress: { xp: number; level: number; data: Data };
  result: Result;
  xpAwarded: number;
}

/**
 * Upserts the progress row and appends the result in one D1 batch (one transaction), so a
 * round is either fully stored or not at all. About 2 row writes per round.
 *
 * `extra` statements (ENH-0035: the reward track) run after those two in the same batch; their
 * results come back in `extra`, in order.
 */
export async function saveResult<Data, Result>(
  db: D1Database,
  input: SaveResultInput<Data, Result>,
  now = new Date(),
  extra: readonly D1PreparedStatement[] = [],
): Promise<{ progress: StoredProgress<Data>; result: StoredResult<Result>; extra: D1Result[] }> {
  const ts = toIso(now);
  const [progressRes, resultRes, ...extraRes] = await db.batch([
    db
      .prepare(
        `INSERT INTO app_progress (user_id, app_id, schema_version, xp, level, data, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT (user_id, app_id) DO UPDATE SET
           schema_version = excluded.schema_version,
           xp = excluded.xp,
           level = excluded.level,
           data = excluded.data,
           updated_at = excluded.updated_at
         RETURNING ${PROGRESS_COLUMNS}`,
      )
      .bind(
        input.userId,
        input.appId,
        input.schemaVersion,
        input.progress.xp,
        input.progress.level,
        JSON.stringify(input.progress.data),
        ts,
      ),
    db
      .prepare(
        `INSERT INTO app_results (user_id, app_id, result, xp_awarded, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5)
         RETURNING id, user_id, app_id, result, xp_awarded, created_at`,
      )
      .bind(input.userId, input.appId, JSON.stringify(input.result), input.xpAwarded, ts),
    ...extra,
  ]);
  const progressRow = progressRes?.results[0] as ProgressRow | undefined;
  const resultRow = resultRes?.results[0] as ResultRow | undefined;
  if (!progressRow || !resultRow) throw new Error('saveResult returned no rows');
  return {
    progress: progressFromRow<Data>(progressRow),
    result: resultFromRow<Result>(resultRow),
    extra: extraRes,
  };
}

/** Most recent results first. */
export async function listResults<Result = unknown>(
  db: D1Database,
  userId: number,
  appId: string,
  limit = 20,
): Promise<StoredResult<Result>[]> {
  const { results } = await db
    .prepare(
      `SELECT id, user_id, app_id, result, xp_awarded, created_at FROM app_results
       WHERE user_id = ? AND app_id = ? ORDER BY created_at DESC, id DESC LIMIT ?`,
    )
    .bind(userId, appId, limit)
    .all<ResultRow>();
  return results.map((row) => resultFromRow<Result>(row));
}

/** Deletes results created before `cutoff` (planned 180-day cron purge). */
export async function purgeResultsBefore(db: D1Database, cutoff: Date): Promise<number> {
  const res = await db
    .prepare('DELETE FROM app_results WHERE created_at < ?')
    .bind(toIso(cutoff))
    .run();
  return res.meta.changes;
}

import type { AdminUserProgress } from '../../shared/admin';

/**
 * Read-only progress overview for the admin console (ENH-0018). One query over `users` LEFT
 * JOIN `app_progress` (one row per user per game; `updated_at` is when the latest round was
 * saved), so every user is listed and a user who has not played has `apps: []`.
 * Only ids, game, level, XP and time leave the database: never `data`, PINs or hashes.
 */
interface Row {
  user_id: number;
  app_id: string | null;
  level: number | null;
  xp: number | null;
  updated_at: string | null;
}

/** Every user by id; each user's games most recently played first (ties by game id). */
export async function listProgressForAdmin(db: D1Database): Promise<AdminUserProgress[]> {
  const { results } = await db
    .prepare(
      `SELECT users.id AS user_id, p.app_id, p.level, p.xp, p.updated_at
       FROM users LEFT JOIN app_progress AS p ON p.user_id = users.id
       ORDER BY users.id, p.updated_at DESC, p.app_id`,
    )
    .all<Row>();

  const byUser = new Map<number, AdminUserProgress>();
  for (const row of results) {
    let entry = byUser.get(row.user_id);
    if (!entry) {
      entry = { userId: row.user_id, apps: [] };
      byUser.set(row.user_id, entry);
    }
    // NULL app_id: the LEFT JOIN row of a user without progress. The other columns are
    // NOT NULL in the schema whenever app_id is set.
    if (row.app_id !== null && row.updated_at !== null) {
      entry.apps.push({
        appId: row.app_id,
        level: row.level ?? 1,
        xp: row.xp ?? 0,
        lastPlayedAt: row.updated_at,
      });
    }
  }
  return [...byUser.values()];
}

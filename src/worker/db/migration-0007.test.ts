import { applyD1Migrations } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';

// ENH-0020: migration 0007 adds the new table `user_daily_goal`. Additive only: this test runs
// 0001-0006 on the empty MIGRATION_TEST_DB, seeds rows, applies 0007 and proves that every table
// keeps its rows and values, the only schema change is the new (empty) table, it cascades from
// users, and its CHECKs hold. Rollback (v0.12.x) is safe because older builds never read it.

declare global {
  namespace Cloudflare {
    interface Env {
      MIGRATION_TEST_DB: D1Database;
    }
  }
}

const mdb = (): D1Database => env.MIGRATION_TEST_DB;

const TABLES: Record<string, string> = {
  users: 'id',
  account_requests: 'id',
  sessions: 'token_hash',
  app_progress: 'user_id, app_id',
  app_results: 'id',
  user_rewards: 'user_id',
  login_attempts: 'key',
  admin_setup_codes: 'code_hash',
};
const CHILDREN = ['sessions', 'app_progress', 'app_results', 'user_rewards', 'user_daily_goal'];

const HASH = 'pbkdf2-sha256$1$c2FsdA==$aGFzaA==';
const T = '2026-12-08T10:00:00.000Z';
const hex = (n: number) => n.toString(16).padStart(64, '0');

async function dump(table: string): Promise<Record<string, unknown>[]> {
  const { results } = await mdb()
    .prepare(`SELECT * FROM ${table} ORDER BY ${TABLES[table]}`)
    .all<Record<string, unknown>>();
  return results;
}

async function schemaSql(): Promise<Record<string, string>> {
  const { results } = await mdb()
    .prepare(
      `SELECT name, sql FROM sqlite_master
       WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name != 'd1_migrations'
       ORDER BY name`,
    )
    .all<{ name: string; sql: string | null }>();
  return Object.fromEntries(results.map((r) => [r.name, r.sql ?? '']));
}

async function emptyDatabase(): Promise<void> {
  const { results } = await mdb()
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
    .all<{ name: string }>();
  const tables = results.map((r) => r.name);
  const order = [...CHILDREN, ...tables.filter((t) => !CHILDREN.includes(t))];
  for (const t of order) if (tables.includes(t)) await mdb().prepare(`DROP TABLE "${t}"`).run();
}

const migrations = () => env.TEST_MIGRATIONS;

async function seed(): Promise<void> {
  const d = mdb();
  const user = d.prepare(
    `INSERT INTO users (id, username, pin_hash, role, language, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  await d.batch([
    user.bind(3, 'ada', HASH, 'admin', 'en', T, T),
    user.bind(7, 'ola_99', HASH, 'learner', 'nb', T, T),
    user.bind(12, 'kari-b', HASH, 'learner', 'fr', T, T),
    d
      .prepare(
        `INSERT INTO account_requests (id, username, pin_hash, language, created_at)
         VALUES (4, 'per', ?, 'nb', ?)`,
      )
      .bind(HASH, T),
    d
      .prepare(
        `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, refreshed_at)
         VALUES (?, 7, ?, ?, ?)`,
      )
      .bind(hex(1), T, '2026-12-15T10:00:00.000Z', T),
    d
      .prepare(
        `INSERT INTO app_progress (user_id, app_id, schema_version, xp, level, data, updated_at)
         VALUES (7, 'math', 1, 15, 1, '{"a":"ø é"}', ?)`,
      )
      .bind(T),
    d
      .prepare(
        `INSERT INTO app_results (id, user_id, app_id, result, xp_awarded, created_at)
         VALUES (5, 7, 'math', '{"correct":8,"total":10}', 16, ?)`,
      )
      .bind(T),
    d
      .prepare(
        `INSERT INTO user_rewards (user_id, reward_xp, day, day_xp, updated_at, equipped)
         VALUES (7, 2535, '2026-12-08', 400, ?, 'scarf'), (12, 135, '', 0, ?, NULL)`,
      )
      .bind(T, T),
    d
      .prepare(
        `INSERT INTO login_attempts (key, count, window_start, locked_until)
         VALUES ('u:ola_99', 3, ?, NULL)`,
      )
      .bind(T),
    d
      .prepare(
        `INSERT INTO admin_setup_codes (code_hash, purpose, created_at, expires_at)
         VALUES (?, 'recovery', ?, ?)`,
      )
      .bind(hex(99), T, '2026-12-09T10:00:00.000Z'),
  ]);
}

describe('migration 0007 (user_daily_goal): a new table, keeps every row', () => {
  let before: Record<string, Record<string, unknown>[]>;
  let sqlBefore: Record<string, string>;

  beforeAll(async () => {
    await emptyDatabase();
    const upTo0006 = migrations().filter((m) => m.name < '0007');
    expect(upTo0006.map((m) => m.name.slice(0, 4))).toEqual([
      '0001',
      '0002',
      '0004',
      '0005',
      '0006',
    ]);
    await applyD1Migrations(mdb(), upTo0006);
    await seed();
    before = {};
    for (const t of Object.keys(TABLES)) before[t] = await dump(t);
    sqlBefore = await schemaSql();
    const only0007 = migrations().filter((m) => m.name.startsWith('0007_'));
    expect(only0007).toHaveLength(1);
    await applyD1Migrations(mdb(), only0007);
  });

  it.each(Object.keys(TABLES))('%s keeps its row count and contents', async (t) => {
    const after = await dump(t);
    expect(after.length, `${t} row count`).toBe(before[t]!.length);
    expect(after).toEqual(before[t]);
  });

  it('only adds user_daily_goal (empty, no backfill); nothing else in the schema moved', async () => {
    const sqlAfter = await schemaSql();
    expect(Object.keys(sqlAfter).filter((n) => !(n in sqlBefore))).toEqual(['user_daily_goal']);
    for (const name of Object.keys(sqlBefore)) expect(sqlAfter[name], name).toBe(sqlBefore[name]);
    const { results } = await mdb()
      .prepare('PRAGMA table_info(user_daily_goal)')
      .all<{ name: string; type: string; notnull: number; pk: number }>();
    expect(results.map((c) => [c.name, c.type, c.notnull, c.pk])).toEqual([
      ['user_id', 'INTEGER', 0, 1],
      ['day', 'TEXT', 1, 0],
      ['rounds', 'INTEGER', 1, 0],
      ['streak', 'INTEGER', 1, 0],
      ['last_met_day', 'TEXT', 1, 0],
      ['updated_at', 'TEXT', 1, 0],
    ]);
    const n = await mdb()
      .prepare('SELECT count(*) AS n FROM user_daily_goal')
      .first<{ n: number }>();
    expect(n?.n).toBe(0);
  });

  it('defaults and CHECKs: no negative rounds or streak', async () => {
    const d = mdb();
    await d
      .prepare(`INSERT INTO user_daily_goal (user_id, updated_at) VALUES (12, ?)`)
      .bind(T)
      .run();
    expect(
      await d.prepare('SELECT day, rounds, streak, last_met_day FROM user_daily_goal').first(),
    ).toEqual({ day: '', rounds: 0, streak: 0, last_met_day: '' });
    await expect(
      d.prepare('UPDATE user_daily_goal SET rounds = -1 WHERE user_id = 12').run(),
    ).rejects.toThrow(/CHECK constraint failed/);
    await expect(
      d.prepare('UPDATE user_daily_goal SET streak = -1 WHERE user_id = 12').run(),
    ).rejects.toThrow(/CHECK constraint failed/);
  });

  it('user_daily_goal cascades from users, like the other children', async () => {
    const d = mdb();
    const { results } = await d.prepare('PRAGMA foreign_key_list(user_daily_goal)').all();
    expect(results).toEqual([
      expect.objectContaining({ table: 'users', from: 'user_id', on_delete: 'CASCADE' }),
    ]);
    await d
      .prepare(
        `INSERT INTO user_daily_goal (user_id, day, rounds, streak, last_met_day, updated_at)
         VALUES (7, '2026-12-15', 3, 2, '2026-12-15', ?)`,
      )
      .bind(T)
      .run();
    await d.prepare('DELETE FROM users WHERE id = 7').run();
    for (const t of CHILDREN) {
      const row = await d
        .prepare(`SELECT count(*) AS n FROM ${t} WHERE user_id = 7`)
        .first<{ n: number }>();
      expect(row?.n, t).toBe(0);
    }
    const rest = await d.prepare('SELECT user_id FROM user_daily_goal').all<{ user_id: number }>();
    expect(rest.results.map((r) => r.user_id)).toEqual([12]);
  });
});

import { applyD1Migrations } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';

// ENH-0057: migration 0009 adds the new table `feedback_reports` ("Tell us" reports). Additive
// only: this test runs every earlier migration (0001-0007, and BUG-0044's 0008 once it is on main)
// on the empty MIGRATION_TEST_DB, seeds rows, applies 0009 and proves that every table keeps its
// rows and values, the only schema change is the new (empty) table and its index, it cascades
// from users, and its CHECKs hold.
//
// Rollback note: v0.13.x never reads or writes `feedback_reports`, so running a v0.13.0 build on a
// D1 with 0009 applied (and reports stored) works as before; the table and its rows simply stay
// until the next forward deploy shows them again. No down migration is needed (QA verifies on a
// local D1, see the item).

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
  user_daily_goal: 'user_id',
};
const CHILDREN = [
  'sessions',
  'app_progress',
  'app_results',
  'user_rewards',
  'user_daily_goal',
  'feedback_reports',
];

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
    d
      .prepare(
        `INSERT INTO user_daily_goal (user_id, day, rounds, streak, last_met_day, updated_at)
         VALUES (7, '2026-12-08', 2, 1, '2026-12-07', ?)`,
      )
      .bind(T),
  ]);
}

describe('migration 0009 (feedback_reports): a new table, keeps every row', () => {
  let before: Record<string, Record<string, unknown>[]>;
  let sqlBefore: Record<string, string>;

  beforeAll(async () => {
    await emptyDatabase();
    const earlier = migrations().filter((m) => m.name < '0009');
    // 0008 (BUG-0044) may or may not be on this branch yet; everything up to 0007 must be.
    expect(earlier.map((m) => m.name.slice(0, 4))).toEqual(
      expect.arrayContaining(['0001', '0002', '0004', '0005', '0006', '0007']),
    );
    await applyD1Migrations(mdb(), earlier);
    await seed();
    before = {};
    for (const t of Object.keys(TABLES)) before[t] = await dump(t);
    sqlBefore = await schemaSql();
    const only0009 = migrations().filter((m) => m.name.startsWith('0009_'));
    expect(only0009).toHaveLength(1);
    await applyD1Migrations(mdb(), only0009);
  });

  it.each(Object.keys(TABLES))('%s keeps its row count and contents', async (t) => {
    const after = await dump(t);
    expect(after.length, `${t} row count`).toBe(before[t]!.length);
    expect(after).toEqual(before[t]);
  });

  it('only adds feedback_reports and its index (empty, no backfill); nothing else moved', async () => {
    const sqlAfter = await schemaSql();
    expect(Object.keys(sqlAfter).filter((n) => !(n in sqlBefore))).toEqual([
      'feedback_reports',
      'feedback_reports_created_at',
    ]);
    for (const name of Object.keys(sqlBefore)) expect(sqlAfter[name], name).toBe(sqlBefore[name]);
    const { results } = await mdb()
      .prepare('PRAGMA table_info(feedback_reports)')
      .all<{ name: string; type: string; notnull: number; pk: number }>();
    expect(results.map((c) => [c.name, c.type, c.notnull, c.pk])).toEqual([
      ['id', 'INTEGER', 0, 1],
      ['user_id', 'INTEGER', 1, 0],
      ['kind', 'TEXT', 1, 0],
      ['message', 'TEXT', 1, 0],
      ['path', 'TEXT', 1, 0],
      ['app_id', 'TEXT', 0, 0],
      ['lang', 'TEXT', 1, 0],
      ['app_version', 'TEXT', 1, 0],
      ['screen', 'TEXT', 1, 0],
      ['text_scale', 'INTEGER', 1, 0],
      ['created_at', 'TEXT', 1, 0],
    ]);
    const n = await mdb()
      .prepare('SELECT count(*) AS n FROM feedback_reports')
      .first<{ n: number }>();
    expect(n?.n).toBe(0);
  });

  const insert = (userId: number, kind: string, message: string) =>
    mdb()
      .prepare(
        `INSERT INTO feedback_reports
           (user_id, kind, message, path, app_id, lang, app_version, screen, text_scale, created_at)
         VALUES (?, ?, ?, '/apps/math', 'math', 'nb', 'dev', '320x640', 200, ?)`,
      )
      .bind(userId, kind, message, T)
      .run();

  it('CHECKs: kind is bug or idea, message 1-500 characters', async () => {
    await insert(12, 'bug', 'x'.repeat(500));
    await insert(12, 'idea', 'ø');
    await expect(insert(12, 'other', 'x')).rejects.toThrow(/CHECK constraint failed/);
    await expect(insert(12, 'bug', '')).rejects.toThrow(/CHECK constraint failed/);
    await expect(insert(12, 'bug', 'x'.repeat(501))).rejects.toThrow(/CHECK constraint failed/);
    await mdb().prepare('DELETE FROM feedback_reports').run();
  });

  it('feedback_reports cascades from users, like the other children', async () => {
    const d = mdb();
    const { results } = await d.prepare('PRAGMA foreign_key_list(feedback_reports)').all();
    expect(results).toEqual([
      expect.objectContaining({ table: 'users', from: 'user_id', on_delete: 'CASCADE' }),
    ]);
    await insert(7, 'bug', 'from ola');
    await insert(12, 'idea', 'from kari');
    await d.prepare('DELETE FROM users WHERE id = 7').run();
    for (const t of CHILDREN) {
      const row = await d
        .prepare(`SELECT count(*) AS n FROM ${t} WHERE user_id = 7`)
        .first<{ n: number }>();
      expect(row?.n, t).toBe(0);
    }
    const rest = await d.prepare('SELECT user_id FROM feedback_reports').all<{ user_id: number }>();
    expect(rest.results.map((r) => r.user_id)).toEqual([12]);
  });
});

import { applyD1Migrations } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';

// BUG-0044: migration 0008 adds the nullable column `app_results.round_key` and the partial
// unique index `idx_app_results_round_key (user_id, round_key) WHERE round_key IS NOT NULL`.
// Additive only: this test runs 0001-0007 on the empty MIGRATION_TEST_DB, seeds rows, applies
// 0008 and proves that every table keeps its rows and values (old results get NULL), the only
// schema changes are the column and the index, the key is unique per user only, NULL keys never
// conflict, and an INSERT written like v0.13.0's (no round_key) still works (rollback).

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
    d
      .prepare(
        `INSERT INTO user_daily_goal (user_id, day, rounds, streak, last_met_day, updated_at)
         VALUES (7, '2026-12-08', 2, 1, '2026-12-07', ?)`,
      )
      .bind(T),
  ]);
}

const K1 = '0b5f6a3e-2c1d-4e8f-9a7b-1c2d3e4f5a6b';
const K2 = '9f8e7d6c-5b4a-4321-8fed-cba987654321';

/** An app_results INSERT exactly as v0.13.0 writes it (src/worker/db/progress.ts at v0.13.0). */
const v013Insert = (userId: number) =>
  mdb()
    .prepare(
      `INSERT INTO app_results (user_id, app_id, result, xp_awarded, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5)
       RETURNING id, user_id, app_id, result, xp_awarded, created_at`,
    )
    .bind(userId, 'math', '{"correct":10,"total":10}', 20, T);

const keyedInsert = (userId: number, key: string | null) =>
  mdb()
    .prepare(
      `INSERT INTO app_results (user_id, app_id, result, xp_awarded, created_at, round_key)
       VALUES (?, 'math', '{}', 20, ?, ?)`,
    )
    .bind(userId, T, key);

describe('migration 0008 (app_results.round_key): additive, keeps every row', () => {
  let before: Record<string, Record<string, unknown>[]>;
  let sqlBefore: Record<string, string>;

  beforeAll(async () => {
    await emptyDatabase();
    const upTo0007 = migrations().filter((m) => m.name < '0008');
    expect(upTo0007.map((m) => m.name.slice(0, 4))).toEqual([
      '0001',
      '0002',
      '0004',
      '0005',
      '0006',
      '0007',
    ]);
    await applyD1Migrations(mdb(), upTo0007);
    await seed();
    before = {};
    for (const t of Object.keys(TABLES)) before[t] = await dump(t);
    sqlBefore = await schemaSql();
    const only0008 = migrations().filter((m) => m.name.startsWith('0008_'));
    expect(only0008).toHaveLength(1);
    await applyD1Migrations(mdb(), only0008);
  });

  it.each(Object.keys(TABLES))('%s keeps its row count and contents', async (t) => {
    const after = await dump(t);
    expect(after.length, `${t} row count`).toBe(before[t]!.length);
    if (t === 'app_results') {
      // The only difference: the new column, NULL on every old row (no backfill).
      expect(after).toEqual(before[t]!.map((row) => ({ ...row, round_key: null })));
    } else {
      expect(after).toEqual(before[t]);
    }
  });

  it('only adds round_key (nullable TEXT, last) and the partial unique index', async () => {
    const sqlAfter = await schemaSql();
    expect(Object.keys(sqlAfter).filter((n) => !(n in sqlBefore))).toEqual([
      'idx_app_results_round_key',
    ]);
    for (const name of Object.keys(sqlBefore)) {
      if (name !== 'app_results') expect(sqlAfter[name], name).toBe(sqlBefore[name]);
    }
    expect(sqlAfter.idx_app_results_round_key).toMatch(
      /CREATE UNIQUE INDEX idx_app_results_round_key ON app_results \(user_id, round_key\)\s+WHERE round_key IS NOT NULL/,
    );
    const { results } = await mdb()
      .prepare('PRAGMA table_info(app_results)')
      .all<{ name: string; type: string; notnull: number; pk: number; dflt_value: unknown }>();
    expect(results.map((c) => c.name)).toEqual([
      'id',
      'user_id',
      'app_id',
      'result',
      'xp_awarded',
      'created_at',
      'round_key',
    ]);
    expect(results.at(-1)).toMatchObject({ type: 'TEXT', notnull: 0, pk: 0, dflt_value: null });
  });

  it('rollback: an INSERT written like v0.13.0 still saves rounds, again and again (NULL key)', async () => {
    const a = await v013Insert(12).first<{ id: number }>();
    const b = await v013Insert(12).first<{ id: number }>();
    expect(a?.id).toBeGreaterThan(0);
    expect(b?.id).toBeGreaterThan(a!.id);
    const n = await mdb()
      .prepare('SELECT count(*) AS n FROM app_results WHERE user_id = 12 AND round_key IS NULL')
      .first<{ n: number }>();
    expect(n?.n).toBe(2);
  });

  it('a key is unique per user; another user may use the same key; NULL never conflicts', async () => {
    await keyedInsert(12, K1).run();
    await expect(keyedInsert(12, K1).run()).rejects.toThrow(
      /UNIQUE constraint failed: app_results\.user_id, app_results\.round_key/,
    );
    await keyedInsert(3, K1).run();
    await keyedInsert(12, K2).run();
    await keyedInsert(12, null).run();
    await keyedInsert(12, null).run();
    const { results } = await mdb()
      .prepare(
        `SELECT user_id, round_key FROM app_results
         WHERE round_key IS NOT NULL ORDER BY user_id, round_key`,
      )
      .all();
    expect(results).toEqual([
      { user_id: 3, round_key: K1 },
      { user_id: 12, round_key: K1 },
      { user_id: 12, round_key: K2 },
    ]);
  });

  it('keyed results still cascade with their user', async () => {
    await mdb().prepare('DELETE FROM users WHERE id = 12').run();
    const n = await mdb()
      .prepare('SELECT count(*) AS n FROM app_results WHERE user_id = 12')
      .first<{ n: number }>();
    expect(n?.n).toBe(0);
  });
});

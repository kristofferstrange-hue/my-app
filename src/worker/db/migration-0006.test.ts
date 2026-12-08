import { applyD1Migrations } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';

// ENH-0040: migration 0006 adds `user_rewards.equipped` (nullable). Additive only: this test
// runs 0001-0005 on the empty MIGRATION_TEST_DB, seeds rows, applies 0006 and proves that every
// table keeps its rows and values, the new column is NULL, and nothing else in the schema moved.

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
const CHILDREN = ['sessions', 'app_progress', 'app_results', 'user_rewards'];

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
        `INSERT INTO user_rewards (user_id, reward_xp, day, day_xp, updated_at)
         VALUES (7, 2535, '2026-12-08', 400, ?), (12, 135, '', 0, ?)`,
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

describe('migration 0006 (user_rewards.equipped): additive, keeps every row', () => {
  let before: Record<string, Record<string, unknown>[]>;
  let sqlBefore: Record<string, string>;

  beforeAll(async () => {
    await emptyDatabase();
    const upTo0005 = migrations().filter((m) => m.name < '0006');
    expect(upTo0005.map((m) => m.name.slice(0, 4))).toEqual(['0001', '0002', '0004', '0005']);
    await applyD1Migrations(mdb(), upTo0005);
    await seed();
    before = {};
    for (const t of Object.keys(TABLES)) before[t] = await dump(t);
    sqlBefore = await schemaSql();
    const only0006 = migrations().filter((m) => m.name.startsWith('0006_'));
    expect(only0006).toHaveLength(1);
    await applyD1Migrations(mdb(), only0006);
  });

  it.each(Object.keys(TABLES).filter((t) => t !== 'user_rewards'))(
    '%s keeps its row count and contents',
    async (t) => {
      const after = await dump(t);
      expect(after.length, `${t} row count`).toBe(before[t]!.length);
      expect(after).toEqual(before[t]);
    },
  );

  it('user_rewards keeps every row and value; equipped is NULL (no outfit)', async () => {
    const after = await dump('user_rewards');
    expect(after).toHaveLength(2);
    expect(after).toEqual(before.user_rewards!.map((row) => ({ ...row, equipped: null })));
  });

  it('only user_rewards changed, and only by the one new nullable TEXT column', async () => {
    const sqlAfter = await schemaSql();
    expect(Object.keys(sqlAfter)).toEqual(Object.keys(sqlBefore));
    for (const name of Object.keys(sqlBefore)) {
      if (name !== 'user_rewards') expect(sqlAfter[name], name).toBe(sqlBefore[name]);
    }
    const { results } = await mdb()
      .prepare('PRAGMA table_info(user_rewards)')
      .all<{ name: string; type: string; notnull: number; dflt_value: unknown }>();
    expect(results.map((c) => c.name)).toEqual([
      'user_id',
      'reward_xp',
      'day',
      'day_xp',
      'updated_at',
      'equipped',
    ]);
    expect(results.at(-1)).toMatchObject({ type: 'TEXT', notnull: 0, dflt_value: null });
  });

  it('children still cascade from users (no rebuild happened)', async () => {
    const d = mdb();
    const { results } = await d.prepare('PRAGMA foreign_key_list(user_rewards)').all();
    expect(results).toEqual([
      expect.objectContaining({ table: 'users', from: 'user_id', on_delete: 'CASCADE' }),
    ]);
    await d.prepare(`UPDATE user_rewards SET equipped = 'scarf' WHERE user_id = 7`).run();
    await d.prepare('DELETE FROM users WHERE id = 7').run();
    for (const t of CHILDREN) {
      const row = await d
        .prepare(`SELECT count(*) AS n FROM ${t} WHERE user_id = 7`)
        .first<{ n: number }>();
      expect(row?.n, t).toBe(0);
    }
    const rest = await d.prepare('SELECT user_id FROM user_rewards').all<{ user_id: number }>();
    expect(rest.results.map((r) => r.user_id)).toEqual([12]);
  });
});

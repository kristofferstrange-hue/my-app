import { applyD1Migrations } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';

// ENH-0036: migration 0003 rebuilds `users` and `account_requests` to allow language 'fr'.
// The danger is data loss: in D1 `DROP TABLE users` cascades to sessions, app_progress and
// app_results. This test runs 0001 + 0002 on an empty database (MIGRATION_TEST_DB, see
// vitest.config.ts), seeds rows in EVERY table, applies 0003 and proves that every table has
// the same rows, columns, foreign keys and indexes afterwards.

declare global {
  namespace Cloudflare {
    interface Env {
      MIGRATION_TEST_DB: D1Database;
    }
  }
}

const mdb = (): D1Database => env.MIGRATION_TEST_DB;

/** Every table the app owns, with an ORDER BY that makes the dump deterministic. */
const TABLES: Record<string, string> = {
  users: 'id',
  account_requests: 'id',
  sessions: 'token_hash',
  app_progress: 'user_id, app_id',
  app_results: 'id',
  login_attempts: 'key',
  admin_setup_codes: 'code_hash',
};

const HASH = 'pbkdf2-sha256$1$c2FsdA==$aGFzaA==';
const T = '2026-12-07T10:00:00.000Z';
const hex = (n: number) => n.toString(16).padStart(64, '0');

async function dump(table: string): Promise<unknown[]> {
  const { results } = await mdb()
    .prepare(`SELECT * FROM ${table} ORDER BY ${TABLES[table]}`)
    .all();
  return results;
}

async function dumpAll(): Promise<Record<string, unknown[]>> {
  const out: Record<string, unknown[]> = {};
  for (const table of Object.keys(TABLES)) out[table] = await dump(table);
  return out;
}

async function schemaObjects(type: 'table' | 'index'): Promise<string[]> {
  const { results } = await mdb()
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = ? AND name NOT LIKE 'sqlite_%' ORDER BY name`,
    )
    .bind(type)
    .all<{ name: string }>();
  return results.map((r) => r.name);
}

async function foreignKeys(table: string) {
  const { results } = await mdb().prepare(`PRAGMA foreign_key_list(${table})`).all();
  return results;
}

/** Leaves MIGRATION_TEST_DB empty (it may survive a watch-mode rerun). Children first. */
async function emptyDatabase(): Promise<void> {
  const tables = await schemaObjects('table');
  const order = [
    'app_results',
    'app_progress',
    'sessions',
    ...tables.filter((t) => !['app_results', 'app_progress', 'sessions'].includes(t)),
  ];
  for (const t of order) if (tables.includes(t)) await mdb().prepare(`DROP TABLE "${t}"`).run();
}

const migrations = () => env.TEST_MIGRATIONS;
const upTo0002 = () => migrations().filter((m) => m.name < '0003');
const only0003 = () => migrations().filter((m) => m.name.startsWith('0003_'));

async function seed(): Promise<void> {
  const d = mdb();
  const user = d.prepare(
    `INSERT INTO users (id, username, pin_hash, role, language, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const session = d.prepare(
    `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, refreshed_at)
     VALUES (?, ?, ?, ?, ?)`,
  );
  const progress = d.prepare(
    `INSERT INTO app_progress (user_id, app_id, schema_version, xp, level, data, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const result = d.prepare(
    `INSERT INTO app_results (id, user_id, app_id, result, xp_awarded, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  await d.batch([
    // Gaps in the ids on purpose: the rebuild must keep ids, not renumber them.
    user.bind(3, 'ada', HASH, 'admin', 'en', T, T),
    user.bind(7, 'ola_99', HASH, 'learner', 'nb', T, '2026-12-07T11:00:00.000Z'),
    user.bind(12, 'kari-b', HASH, 'learner', 'en', T, T),
    d
      .prepare(
        `INSERT INTO account_requests (id, username, pin_hash, language, created_at)
         VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)`,
      )
      .bind(4, 'per', HASH, 'nb', T, 9, 'liv', HASH, 'en', T),
    session.bind(hex(1), 3, T, '2026-12-14T10:00:00.000Z', T),
    session.bind(hex(2), 7, T, '2026-12-14T10:00:00.000Z', T),
    session.bind(hex(3), 7, T, '2026-12-15T10:00:00.000Z', T),
    progress.bind(7, 'tell-time', 3, 120, 2, '{"level":2,"streak":[1,0,1]}', T),
    progress.bind(12, 'tell-time', 3, 0, 1, '{}', T),
    progress.bind(7, 'math', 1, 15, 1, '{"a":"ø æ å é"}', T),
    result.bind(5, 7, 'tell-time', '{"correct":8,"total":10}', 16, T),
    result.bind(6, 7, 'tell-time', '{"correct":10,"total":10}', 20, '2026-12-07T10:05:00.000Z'),
    result.bind(11, 12, 'tell-time', '{"correct":0,"total":10}', 0, T),
    d
      .prepare(
        `INSERT INTO login_attempts (key, count, window_start, locked_until)
         VALUES ('u:ola_99', 3, ?, NULL), ('c:abc', 10, ?, '2026-12-07T10:15:00.000Z')`,
      )
      .bind(T, T),
    d
      .prepare(
        `INSERT INTO admin_setup_codes (code_hash, purpose, created_at, expires_at)
         VALUES (?, 'recovery', ?, ?)`,
      )
      .bind(hex(99), T, '2026-12-08T10:00:00.000Z'),
  ]);
}

describe('migration 0003 (language fr): rebuilds users without losing any row', () => {
  let before: Record<string, unknown[]>;
  let tablesBefore: string[];
  let indexesBefore: string[];
  const fksBefore: Record<string, unknown[]> = {};

  beforeAll(async () => {
    await emptyDatabase();
    await applyD1Migrations(mdb(), upTo0002());
    await seed();
    before = await dumpAll();
    tablesBefore = await schemaObjects('table');
    indexesBefore = await schemaObjects('index');
    for (const t of ['sessions', 'app_progress', 'app_results']) {
      fksBefore[t] = await foreignKeys(t);
    }
    expect(only0003()).toHaveLength(1);
    await applyD1Migrations(mdb(), only0003());
  });

  it('runs with foreign keys ON, as production D1 does (else this test would prove nothing)', async () => {
    const row = await mdb().prepare('PRAGMA foreign_keys').first<{ foreign_keys: number }>();
    expect(row?.foreign_keys).toBe(1);
  });

  it('the seed has rows in every table', () => {
    for (const [table, rows] of Object.entries(before)) {
      expect(rows.length, table).toBeGreaterThanOrEqual(1);
    }
  });

  it.each(Object.keys(TABLES))('%s has the same row count and contents after 0003', async (t) => {
    const after = await dump(t);
    expect(after.length, `${t} row count`).toBe(before[t]?.length);
    expect(after).toEqual(before[t]);
  });

  it('leaves no backup tables and keeps every table and index', async () => {
    expect(await schemaObjects('table')).toEqual(tablesBefore);
    expect(await schemaObjects('index')).toEqual(indexesBefore);
  });

  it('children still reference users(id) ON DELETE CASCADE, with no orphans', async () => {
    for (const t of ['sessions', 'app_progress', 'app_results']) {
      expect(await foreignKeys(t), t).toEqual(fksBefore[t]);
    }
    const { results } = await mdb().prepare('PRAGMA foreign_key_check').all();
    expect(results).toEqual([]);
  });

  it("accepts language 'fr' and still rejects unknown languages", async () => {
    const d = mdb();
    await d.prepare(`UPDATE users SET language = 'fr' WHERE id = 12`).run();
    await d
      .prepare(
        `INSERT INTO account_requests (username, pin_hash, language, created_at)
         VALUES ('marie', ?, 'fr', ?)`,
      )
      .bind(HASH, T)
      .run();
    expect(
      (await d.prepare('SELECT language FROM users WHERE id = 12').first<{ language: string }>())
        ?.language,
    ).toBe('fr');

    await expect(
      d.prepare(`UPDATE users SET language = 'xx' WHERE id = 12`).run(),
    ).rejects.toThrow(/CHECK constraint failed/);
    await expect(
      d
        .prepare(
          `INSERT INTO account_requests (username, pin_hash, language, created_at)
           VALUES ('jean', ?, 'de', ?)`,
        )
        .bind(HASH, T)
        .run(),
    ).rejects.toThrow(/CHECK constraint failed/);
  });

  it('deleting a user still cascades to their sessions, progress and results', async () => {
    const d = mdb();
    await d.prepare('DELETE FROM users WHERE id = 7').run();
    for (const t of ['sessions', 'app_progress', 'app_results']) {
      const row = await d
        .prepare(`SELECT count(*) AS n FROM ${t} WHERE user_id = 7`)
        .first<{ n: number }>();
      expect(row?.n, t).toBe(0);
    }
    // Other users' rows are untouched.
    const kept = await d.prepare('SELECT count(*) AS n FROM sessions').first<{ n: number }>();
    expect(kept?.n).toBe(1);
  });
});

describe('why 0003 drops the children first', () => {
  it('in this runtime, DROP TABLE on a parent deletes child rows through ON DELETE CASCADE', async () => {
    const d = mdb();
    await d.batch([
      d.prepare('DROP TABLE IF EXISTS _probe_child'),
      d.prepare('DROP TABLE IF EXISTS _probe_parent'),
      d.prepare('CREATE TABLE _probe_parent (id INTEGER PRIMARY KEY)'),
      d.prepare(
        'CREATE TABLE _probe_child (id INTEGER PRIMARY KEY, ' +
          'parent_id INTEGER NOT NULL REFERENCES _probe_parent (id) ON DELETE CASCADE)',
      ),
      d.prepare('INSERT INTO _probe_parent (id) VALUES (1)'),
      d.prepare('INSERT INTO _probe_child (id, parent_id) VALUES (1, 1), (2, 1)'),
    ]);
    await d.prepare('DROP TABLE _probe_parent').run();
    const row = await d.prepare('SELECT count(*) AS n FROM _probe_child').first<{ n: number }>();
    expect(row?.n).toBe(0);
    await d.prepare('DROP TABLE _probe_child').run();
  });
});

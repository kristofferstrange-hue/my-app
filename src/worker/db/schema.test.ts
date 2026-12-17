import { beforeEach, describe, expect, it } from 'vitest';
import { FAKE_PIN_HASH, db, fakeTokenHash, makeUser, resetDb } from './test-helpers';

// TASK-0005 AC1-AC3: the schema itself, checked directly against local D1 with raw SQL.

interface ColumnInfo {
  name: string;
  type: string;
  notnull: number;
  pk: number;
}
interface ForeignKeyInfo {
  table: string;
  from: string;
  to: string;
  on_delete: string;
}

async function columns(table: string): Promise<ColumnInfo[]> {
  const { results } = await db().prepare(`PRAGMA table_info(${table})`).all<ColumnInfo>();
  return results;
}
async function foreignKeys(table: string): Promise<ForeignKeyInfo[]> {
  const { results } = await db().prepare(`PRAGMA foreign_key_list(${table})`).all<ForeignKeyInfo>();
  return results;
}

const EXPECTED: Record<string, { columns: string[]; pk: string[] }> = {
  users: {
    columns: ['id', 'username', 'pin_hash', 'role', 'language', 'created_at', 'updated_at'],
    pk: ['id'],
  },
  account_requests: {
    columns: ['id', 'username', 'pin_hash', 'language', 'created_at'],
    pk: ['id'],
  },
  sessions: {
    columns: ['token_hash', 'user_id', 'created_at', 'expires_at', 'refreshed_at'],
    pk: ['token_hash'],
  },
  login_attempts: { columns: ['key', 'count', 'window_start', 'locked_until'], pk: ['key'] },
  app_progress: {
    columns: ['user_id', 'app_id', 'schema_version', 'xp', 'level', 'data', 'updated_at'],
    pk: ['user_id', 'app_id'],
  },
  // `round_key` from BUG-0044 (migration 0008)
  app_results: {
    columns: ['id', 'user_id', 'app_id', 'result', 'xp_awarded', 'created_at', 'round_key'],
    pk: ['id'],
  },
  admin_setup_codes: {
    columns: ['code_hash', 'purpose', 'created_at', 'expires_at'],
    pk: ['code_hash'],
  },
  // ENH-0035 (migration 0004); `equipped` from ENH-0040 (migration 0006)
  user_rewards: {
    columns: ['user_id', 'reward_xp', 'day', 'day_xp', 'updated_at', 'equipped'],
    pk: ['user_id'],
  },
};

beforeEach(resetDb);

describe('schema', () => {
  it.each(Object.entries(EXPECTED))(
    '%s has the documented columns and primary key',
    async (table, spec) => {
      const cols = await columns(table);
      expect(cols.map((c) => c.name)).toEqual(spec.columns);
      const pk = cols.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk);
      expect(pk.map((c) => c.name)).toEqual(spec.pk);
    },
  );

  it.each(['sessions', 'app_progress', 'app_results', 'user_rewards'])(
    '%s.user_id references users(id) ON DELETE CASCADE',
    async (table) => {
      const fks = await foreignKeys(table);
      expect(fks).toEqual([
        expect.objectContaining({
          table: 'users',
          from: 'user_id',
          to: 'id',
          on_delete: 'CASCADE',
        }),
      ]);
    },
  );

  it('D1 enforces foreign keys', async () => {
    const row = await db().prepare('PRAGMA foreign_keys').first<{ foreign_keys: number }>();
    expect(row?.foreign_keys).toBe(1);
    await expect(
      db()
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, refreshed_at)
           VALUES (?, 999999, 'x', 'x', 'x')`,
        )
        .bind(fakeTokenHash(1))
        .run(),
    ).rejects.toThrow(/FOREIGN KEY constraint failed/);
  });

  it('deleting a user cascades to sessions, progress and results (raw SQL)', async () => {
    const ola = await makeUser('ola');
    const kari = await makeUser('kari');
    const d = db();
    for (const [i, u] of [ola, kari].entries()) {
      await d.batch([
        d
          .prepare(
            `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, refreshed_at)
             VALUES (?, ?, 'a', 'b', 'a')`,
          )
          .bind(fakeTokenHash(i + 1), u.id),
        d
          .prepare(
            `INSERT INTO app_progress (user_id, app_id, schema_version, updated_at)
             VALUES (?, 'tell-time', 1, 'a')`,
          )
          .bind(u.id),
        d
          .prepare(
            `INSERT INTO app_results (user_id, app_id, result, created_at)
             VALUES (?, 'tell-time', '{}', 'a')`,
          )
          .bind(u.id),
      ]);
    }

    await d.prepare('DELETE FROM users WHERE id = ?').bind(ola.id).run();

    for (const table of ['sessions', 'app_progress', 'app_results']) {
      const { results } = await d
        .prepare(`SELECT user_id FROM ${table}`)
        .all<{ user_id: number }>();
      expect(
        results.map((r) => r.user_id),
        table,
      ).toEqual([kari.id]);
    }
  });

  it('rejects the same username in a different case', async () => {
    await makeUser('ola');
    // Through the repository (lowercased, then UNIQUE) ...
    await expect(makeUser('OLA')).rejects.toThrow(/username taken/);
    // ... and directly: the CHECK refuses non-lowercase storage, UNIQUE refuses the duplicate.
    const insert = (name: string) =>
      db()
        .prepare(
          `INSERT INTO users (username, pin_hash, created_at, updated_at) VALUES (?, ?, 'a', 'a')`,
        )
        .bind(name, FAKE_PIN_HASH)
        .run();
    await expect(insert('Ola')).rejects.toThrow(/CHECK constraint failed/);
    await expect(insert('ola')).rejects.toThrow(/UNIQUE constraint failed/);
  });

  it.each(['ab', 'a'.repeat(21), 'ola nordmann', 'øyvind', 'ola!', ''])(
    'refuses invalid username %j',
    async (name) => {
      await expect(
        db()
          .prepare(
            `INSERT INTO users (username, pin_hash, created_at, updated_at) VALUES (?, ?, 'a', 'a')`,
          )
          .bind(name, FAKE_PIN_HASH)
          .run(),
      ).rejects.toThrow(/CHECK constraint failed/);
    },
  );

  it.each(['abc', 'a_b-c', '123', 'x'.repeat(20)])('accepts valid username %j', async (name) => {
    await expect(makeUser(name)).resolves.toMatchObject({ username: name });
  });

  it('refuses unknown roles, languages, setup-code purposes and non-JSON data', async () => {
    const d = db();
    const user = await makeUser('ola');
    const attempts = [
      d
        .prepare(
          `INSERT INTO users (username, pin_hash, role, created_at, updated_at)
           VALUES ('kari', ?, 'root', 'a', 'a')`,
        )
        .bind(FAKE_PIN_HASH),
      d
        .prepare(
          `INSERT INTO users (username, pin_hash, language, created_at, updated_at)
           VALUES ('kari', ?, 'de', 'a', 'a')`,
        )
        .bind(FAKE_PIN_HASH),
      d.prepare(
        `INSERT INTO users (username, pin_hash, created_at, updated_at) VALUES ('kari', '1234', 'a', 'a')`,
      ),
      d
        .prepare(
          `INSERT INTO admin_setup_codes (code_hash, purpose, created_at, expires_at)
           VALUES (?, 'other', 'a', 'b')`,
        )
        .bind(fakeTokenHash(1)),
      d
        .prepare(
          `INSERT INTO app_progress (user_id, app_id, schema_version, data, updated_at)
           VALUES (?, 'x', 1, 'not json', 'a')`,
        )
        .bind(user.id),
      d.prepare(
        `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, refreshed_at)
         VALUES ('plain-token', ${user.id}, 'a', 'b', 'a')`,
      ),
    ];
    for (const stmt of attempts) {
      await expect(stmt.run()).rejects.toThrow(/CHECK constraint failed/);
    }
  });

  it('admin_setup_codes accepts a bootstrap and a recovery code hash', async () => {
    const d = db();
    for (const [i, purpose] of ['bootstrap', 'recovery'].entries()) {
      await d
        .prepare(
          `INSERT INTO admin_setup_codes (code_hash, purpose, created_at, expires_at)
           VALUES (?, ?, '2026-11-25T00:00:00.000Z', '2026-11-26T00:00:00.000Z')`,
        )
        .bind(fakeTokenHash(i + 10), purpose)
        .run();
    }
    const row = await d
      .prepare('SELECT COUNT(*) AS n FROM admin_setup_codes')
      .first<{ n: number }>();
    expect(row?.n).toBe(2);
  });
});

// Test double for `wrangler d1 execute ... --json --command "<sql>"` (used by scripts/*.test.mjs).
//
// Runs the SQL against a real SQLite file (node:sqlite) and prints the same JSON shape wrangler
// prints: one { results, success, meta } entry per statement. Every call is appended to
// `<db>.calls.jsonl` so tests can assert what reached the command line.
//
// As a module: executeD1(dbPath, args) -> { code, stdout }.
// As a fake wrangler binary: FAKE_D1_DB=<path> node scripts/testing/fake-d1.mjs <wrangler args>.
import { appendFileSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MIGRATIONS = fileURLToPath(new URL('../../migrations/', import.meta.url));

/**
 * Creates a SQLite file with every migration applied and recorded in d1_migrations, like
 * `wrangler d1 migrations apply`.
 */
export function createDatabase(dbPath) {
  const db = new DatabaseSync(dbPath);
  db.exec(
    'CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, ' +
      'applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)',
  );
  const record = db.prepare('INSERT OR IGNORE INTO d1_migrations (name) VALUES (?)');
  for (const file of readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    db.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
    record.run(file);
  }
  return db;
}

export function executeD1(dbPath, args) {
  appendFileSync(`${dbPath}.calls.jsonl`, JSON.stringify(args) + '\n');
  if (args[0] !== 'd1' || args[1] !== 'execute' || !args.includes('--json')) {
    return { code: 9, stdout: '' };
  }
  const sql = args[args.indexOf('--command') + 1] ?? '';
  const db = new DatabaseSync(dbPath);
  try {
    const out = [];
    for (const statement of sql
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean)) {
      const stmt = db.prepare(statement);
      const results = /^\s*select/i.test(statement) ? stmt.all() : (stmt.run(), []);
      out.push({ results: results.map((r) => ({ ...r })), success: true, meta: { duration: 0 } });
    }
    return { code: 0, stdout: JSON.stringify(out, null, 2) };
  } catch (err) {
    return { code: 1, stdout: JSON.stringify({ error: { text: String(err.message) } }) };
  } finally {
    db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { code, stdout } = executeD1(process.env.FAKE_D1_DB, process.argv.slice(2));
  process.stdout.write(stdout);
  process.exitCode = code;
}

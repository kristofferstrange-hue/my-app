// `npm run db:seed:local` (TASK-0005): creates or resets the documented local test accounts
// (see SEED_USERS in src/worker/db/seed.ts and docs/development.md) in the LOCAL D1 only.
//
// It never touches staging or production: it always runs `wrangler d1 execute --local` and
// refuses every argument (so `--remote` or `--env` cannot be passed through). The PIN hashes use
// PIN_PEPPER from .dev.vars, the same pepper `npm run dev` gives the local Worker.
//
// Run `npm run db:migrate:local` first (or `npm run dev` once).
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { SEED_USERS, buildSeedStatements } from '../src/worker/db/seed.ts';

const args = process.argv.slice(2);
if (args.length > 0) {
  console.error(
    `db:seed:local takes no arguments and only ever seeds the LOCAL database (got: ${args.join(' ')}).\n` +
      'Staging/production accounts are created with a one-time setup code (ADR-0003).',
  );
  process.exit(2);
}

if (!existsSync('.dev.vars') && existsSync('.dev.vars.example')) {
  copyFileSync('.dev.vars.example', '.dev.vars');
  console.log('Created .dev.vars from .dev.vars.example (local-only values).');
}

function readPepper() {
  if (!existsSync('.dev.vars')) return '';
  for (const line of readFileSync('.dev.vars', 'utf8').split(/\r?\n/)) {
    const match = /^\s*PIN_PEPPER\s*=\s*(.*?)\s*$/.exec(line);
    if (match) return match[1].replace(/^(["'])(.*)\1$/, '$2');
  }
  return '';
}

const pepper = readPepper();
if (!pepper) {
  console.error('PIN_PEPPER is missing in .dev.vars (copy .dev.vars.example to .dev.vars).');
  process.exit(1);
}

const statements = await buildSeedStatements(pepper);
const dir = mkdtempSync(join(tmpdir(), 'skillquest-seed-'));
const file = join(dir, 'seed.sql');
writeFileSync(file, statements.join('\n') + '\n');

// The wrangler package `exports` hide bin/, so resolve it next to its package.json.
const wranglerPkg = createRequire(import.meta.url).resolve('wrangler/package.json');
const wrangler = join(dirname(wranglerPkg), 'bin', 'wrangler.js');
const result = spawnSync(
  process.execPath,
  [wrangler, 'd1', 'execute', 'DB', '--local', '--config', 'wrangler.jsonc', '--file', file],
  { stdio: 'inherit' },
);
rmSync(dir, { recursive: true, force: true });

if (result.status !== 0) {
  console.error('Seeding failed. Did you run `npm run db:migrate:local` first?');
  process.exit(result.status ?? 1);
}

console.log('\nLocal test accounts (local D1 only):');
for (const u of SEED_USERS) {
  console.log(`  ${u.role.padEnd(7)}  username: ${u.username.padEnd(8)}  PIN: ${u.pin}`);
}

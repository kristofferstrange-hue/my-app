#!/usr/bin/env node
// `npm run admin:code -- --env <local|staging|production> [--purpose bootstrap|recovery]`
// (TASK-0013, TASK-0010, ADR-0003)
//
// Creates a one-time admin setup code that the parent redeems on `/setup`.
//
// - `bootstrap` (default): only while the environment has zero admins and no live code. The
//   parent creates the first admin.
// - `recovery`: always (also when admins exist); any older unused code is deleted. The parent
//   types their existing username and picks a new PIN (or a free username for a new admin).
//
// - The code is 12 Crockford base32 characters (60 random bits), shown as XXXX-XXXX-XXXX.
// - Only sha256(normalised code) as lowercase hex is stored in D1 table admin_setup_codes, with a
//   24 h expiry. Normalised = spaces and dashes removed, upper case, O -> 0 and I/L -> 1
//   (Crockford). Every other code row is deleted, so at most one code exists per environment.
// - Generation and normalisation follow the same spec as src/shared/setup-code.ts (the Worker's
//   helper). They are implemented here too so this script does not depend on that file;
//   scripts/admin-code.test.mjs checks that both give identical results whenever it exists.
// - The code never goes on a command line: wrangler only ever sees the hash.
// - Bootstrap: nothing is generated when the environment already has an admin, or when a live
//   code (of either purpose) exists. Either purpose: nothing when the table admin_setup_codes is
//   missing. The script says which.
//
// It talks to D1 with `wrangler d1 execute DB --local|--remote --config wrangler.jsonc [--env X]`.
// Staging/production need CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID (in practice: CI only,
// via `.github/scripts/cf-deploy.mjs admin-code`). This module is also imported by cf-deploy.mjs.
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const ENVS = ['local', 'staging', 'production'];
export const PURPOSES = ['bootstrap', 'recovery'];
/** Crockford base32: digits + letters without I, L, O, U. */
export const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE_LENGTH = 12;
export const CODE_TTL_MS = 24 * 60 * 60 * 1000;
export const CONFIG = 'wrangler.jsonc';
const HASH = /^[0-9a-f]{64}$/;
const NORMALIZED = /^[0-9A-HJKMNP-TV-Z]{12}$/;

export class AdminCodeError extends Error {}

/**
 * Returns a fresh code `XXXX-XXXX-XXXX`. Each character takes the low 5 bits of one random byte;
 * 256 is a multiple of 32, so every character is uniform and the code carries 12 x 5 = 60 bits.
 */
export function generateCode(random = randomBytes) {
  const bytes = random(CODE_LENGTH);
  if (bytes.length !== CODE_LENGTH)
    throw new AdminCodeError('random source returned too few bytes');
  let raw = '';
  for (const b of bytes) raw += CROCKFORD[b & 0x1f];
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

/**
 * Same rule as normalizeSetupCode in src/shared/setup-code.ts: drop whitespace and dashes (also
 * Unicode dashes U+2010..U+2015), upper-case, then O -> 0 and I/L -> 1. Returns null when the
 * result is not 12 Crockford characters.
 */
export function normalizeCode(input) {
  if (typeof input !== 'string' || input.length > 64) return null;
  const canonical = input
    .replace(/[\s\-‐-―]/g, '')
    .toUpperCase()
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  return NORMALIZED.test(canonical) ? canonical : null;
}

/** Lowercase hex sha256 of the normalised code (the only thing stored in D1). */
export function hashCode(code) {
  const normalized = normalizeCode(code);
  if (!normalized) throw new AdminCodeError('not a setup code');
  return createHash('sha256').update(normalized, 'utf8').digest('hex');
}

/** The /setup link for an environment's base URL (no trailing slash). */
export function setupUrl(baseUrl) {
  return `${String(baseUrl).replace(/\/+$/, '')}/setup`;
}

export function parseArgs(argv) {
  const opts = { env: undefined, purpose: 'bootstrap' };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const [flag, inline] = arg.startsWith('--') && arg.includes('=') ? arg.split(/=(.*)/s) : [arg];
    const value = () => (inline !== undefined ? inline : argv[++i]);
    if (flag === '--env') opts.env = value();
    else if (flag === '--purpose') opts.purpose = value();
    else throw new AdminCodeError(`Unknown argument '${arg}'`);
  }
  if (!ENVS.includes(opts.env)) {
    throw new AdminCodeError(`--env must be one of ${ENVS.join(', ')} (got '${opts.env ?? ''}')`);
  }
  if (!PURPOSES.includes(opts.purpose)) {
    throw new AdminCodeError(
      `--purpose must be one of ${PURPOSES.join(', ')} (got '${opts.purpose ?? ''}')`,
    );
  }
  return opts;
}

/** Arguments for `wrangler d1 execute` (local D1 uses the top-level config, no --env). */
export function d1Args(env, sql) {
  const target = env === 'local' ? ['--local'] : ['--remote', '--env', env];
  return [
    'd1',
    'execute',
    'DB',
    ...target,
    '--config',
    CONFIG,
    '--json',
    '--yes',
    '--command',
    sql,
  ];
}

/** Parses `wrangler d1 execute --json` stdout into an array of result-row arrays. */
export function parseD1Json(stdout) {
  const start = stdout.indexOf('[');
  let parsed;
  try {
    parsed = JSON.parse(stdout.slice(start));
  } catch {
    parsed = undefined;
  }
  if (start < 0 || !Array.isArray(parsed) || parsed.some((r) => r?.success !== true)) {
    throw new AdminCodeError('Could not read the result of wrangler d1 execute');
  }
  return parsed.map((r) => r.results ?? []);
}

function wranglerBin() {
  // The wrangler package `exports` hide bin/, so resolve it next to its package.json.
  const pkg = createRequire(import.meta.url).resolve('wrangler/package.json');
  return join(dirname(pkg), 'bin', 'wrangler.js');
}

/** Default runner: the repo's pinned wrangler. stderr passes through (it never sees the code). */
export function runWrangler(args) {
  const result = spawnSync(process.execPath, [wranglerBin(), ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, CI: process.env.CI ?? 'true', WRANGLER_SEND_METRICS: 'false' },
  });
  if (result.error) throw new AdminCodeError(`Could not run wrangler: ${result.error.message}`);
  return { code: result.status, stdout: result.stdout ?? '' };
}

function query(run, env, sql, secret) {
  if (secret && (sql.includes(secret) || sql.includes(normalizeCode(secret)))) {
    // Defence in depth: the code itself must never reach argv.
    throw new AdminCodeError('Refusing to pass a setup code to wrangler');
  }
  const res = run(d1Args(env, sql));
  if (res.code !== 0) throw new AdminCodeError(`wrangler d1 execute failed (exit ${res.code})`);
  return parseD1Json(res.stdout);
}

const sqlString = (s) => `'${String(s).replace(/'/g, "''")}'`;

/**
 * Issues a setup code. `bootstrap`: only if the environment needs one (zero admins, no live code).
 * `recovery`: always, replacing any older unused code (TASK-0010).
 *
 * Returns one of:
 *   { status: 'created', code, expiresAt }       code is the only copy; caller shows it once
 *   { status: 'admin-exists', admins }           nothing generated
 *   { status: 'code-live', expiresAt }           nothing generated (bootstrap only: a code is live)
 *   { status: 'no-table' }                       table admin_setup_codes missing, nothing generated
 *
 * @param {{ env: string, purpose?: string, run?: (args: string[]) => {code: number|null, stdout: string},
 *           now?: Date, random?: (n: number) => Uint8Array }} opts
 */
export function issueSetupCode({ env, purpose = 'bootstrap', run = runWrangler, now, random }) {
  if (!ENVS.includes(env)) throw new AdminCodeError(`Unknown environment '${env}'`);
  if (!PURPOSES.includes(purpose)) throw new AdminCodeError(`Unknown purpose '${purpose}'`);
  const nowIso = (now ?? new Date()).toISOString();

  const [state] = query(
    run,
    env,
    "SELECT COUNT(*) AS has_table FROM sqlite_master WHERE type = 'table' AND name = 'admin_setup_codes'",
  );
  if (Number(state?.[0]?.has_table) !== 1) return { status: 'no-table' };

  if (purpose === 'bootstrap') {
    // A live code of either purpose counts: a deploy must not replace a recovery code that was
    // just sent to the parent (a recovery code also works when there is no admin).
    const [admins, live] = query(
      run,
      env,
      "SELECT COUNT(*) AS n FROM users WHERE role='admin'; " +
        `SELECT MAX(expires_at) AS expires_at FROM admin_setup_codes WHERE expires_at > ${sqlString(nowIso)}`,
    );
    const adminCount = Number(admins?.[0]?.n);
    if (!Number.isInteger(adminCount)) throw new AdminCodeError('Could not count admins');
    if (adminCount > 0) return { status: 'admin-exists', admins: adminCount };
    if (live?.[0]?.expires_at) return { status: 'code-live', expiresAt: live[0].expires_at };
  }

  const code = generateCode(random);
  const hash = hashCode(code);
  if (!HASH.test(hash)) throw new AdminCodeError('Unexpected hash format');
  const expiresAt = new Date(Date.parse(nowIso) + CODE_TTL_MS).toISOString();

  // Every row is unused (redeeming deletes its row), so "delete the other unused codes" is
  // "delete all". Then insert ours and read it back by hash.
  const [, , check] = query(
    run,
    env,
    'DELETE FROM admin_setup_codes; ' +
      'INSERT INTO admin_setup_codes (code_hash, purpose, created_at, expires_at) VALUES ' +
      `(${sqlString(hash)}, ${sqlString(purpose)}, ${sqlString(nowIso)}, ${sqlString(expiresAt)}); ` +
      `SELECT COUNT(*) AS n FROM admin_setup_codes WHERE code_hash = ${sqlString(hash)}`,
    code,
  );
  if (Number(check?.[0]?.n) !== 1) throw new AdminCodeError('The new code was not stored');
  return { status: 'created', code, expiresAt };
}

const LOCAL_URL = 'http://localhost:5173';

function main() {
  const { env, purpose } = parseArgs(process.argv.slice(2));
  const result = issueSetupCode({ env, purpose });
  switch (result.status) {
    case 'created':
      console.log(`Setup code for ${env} (${purpose}, valid until ${result.expiresAt}):`);
      console.log('');
      console.log(`  ${result.code}`);
      console.log('');
      console.log(
        `Open ${env === 'local' ? setupUrl(LOCAL_URL) : '<site URL>/setup'} and enter it. It works once.`,
      );
      if (purpose === 'recovery') {
        console.log('Type your existing username and choose a new PIN of 6 to 8 digits.');
      }
      return 0;
    case 'admin-exists':
      console.log(
        `No code generated: ${env} already has ${result.admins} admin(s). ` +
          'For a forgotten admin PIN use --purpose recovery.',
      );
      return 0;
    case 'code-live':
      console.log(
        `No code generated: a setup code for ${env} is still valid until ${result.expiresAt}.`,
      );
      return 0;
    case 'no-table':
      console.error(
        `No code generated: table admin_setup_codes does not exist in ${env}. ` +
          (env === 'local' ? 'Run `npm run db:migrate:local` first.' : 'Apply the D1 migrations.'),
      );
      return 1;
    default:
      throw new AdminCodeError(`Unexpected status ${result.status}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = main();
  } catch (err) {
    console.error(
      err instanceof AdminCodeError ? err.message : `Unexpected error: ${err?.message ?? err}`,
    );
    process.exitCode = 1;
  }
}

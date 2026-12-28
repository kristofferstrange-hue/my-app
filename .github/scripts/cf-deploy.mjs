#!/usr/bin/env node
// Cloudflare provisioning helpers for .github/workflows/_deploy.yml (see docs/adr/0002-hosting.md).
//
//   node .github/scripts/cf-deploy.mjs <command> --env <staging|production>
//
// Commands (all idempotent, none of them ever deletes anything):
//   preflight      Secrets present, API token valid, workers.dev subdomain exists. Read-only.
//   d1             Find the env's D1 database by name; create it (location weur) only if it does not
//                  exist; write its id into the runner's copy of wrangler.jsonc.
//   pepper         Ensure the Worker has PIN_PEPPER. Generated and set ONLY if it is absent; an
//                  existing pepper is never read, replaced or rotated.
//   pepper-verify  Fail unless the Worker has PIN_PEPPER (run after the deploy).
//   url            Resolve the public workers.dev URL (wrangler deploy output, else the API).
//   admin-code     If the env has zero admins and no live bootstrap code, generate a one-time
//                  admin setup code (ADR-0003, scripts/admin-code.mjs). The code is masked, never
//                  logged, and goes only to the job summary and a file for the 1-day artifact
//                  `admin-setup-code`. Skips (with a summary note) if the table does not exist.
//   d1-existing    Like `d1`, but never creates a database: fails if it does not exist. Used by
//                  the manual admin-access.yml workflow, which must not provision anything.
//   admin-recovery-code
//                  Always generate a one-time admin RECOVERY code (TASK-0010), replacing any older
//                  unused code. Same masking, summary and artifact as `admin-code`. Only run from
//                  .github/workflows/admin-access.yml (manual, Scrum Master after the human's go).
//
// TASK-0058 public-repo guard: in a PUBLIC repository anyone can read job summaries and any
// signed-in GitHub user can download artifacts, so both admin-code commands refuse to make a code
// when they run in GitHub Actions (GITHUB_ACTIONS=true) unless BOTH of these say private (or
// internal):
//   REPO_VISIBILITY       from `github.event.repository.visibility` (frozen when the run started;
//                         a re-run of an old run keeps the old value)
//   REPO_VISIBILITY_LIVE  from `GET /repos/{owner}/{repo}` at step time (TASK-0060)
// Unknown, missing or empty values (also an API error) count as public (fail closed). `admin-code` then skips with exit 0 (a deploy
// must not fail); `admin-recovery-code` fails. Local runs (no GITHUB_ACTIONS) are not affected.
//
// BUG-0045: the public address (workers.dev subdomain, host, URL) is masked in the job log as soon as
// a command learns it (maskAddress), and is never written to the job summary, except as the /setup
// link of an admin code, which a public repository never gets. Masks last for one job only, so
// every job that needs the address runs `url` itself.
//
// Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in the environment. Values of secrets are
// never printed. CLOUDFLARE_API_BASE_URL (also honoured by wrangler) can point at a mock API.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { unstable_readConfig } from 'wrangler';
import { issueSetupCode, normalizeCode, setupUrl } from '../../scripts/admin-code.mjs';

const CONFIG = 'wrangler.jsonc';
const ENVS = ['staging', 'production'];
const D1_BINDING = 'DB';
const D1_LOCATION = 'weur';
const PEPPER = 'PIN_PEPPER';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const API = (process.env.CLOUDFLARE_API_BASE_URL || 'https://api.cloudflare.com/client/v4').replace(
  /\/+$/,
  '',
);
const WRANGLER_BIN = path.resolve('node_modules', 'wrangler', 'bin', 'wrangler.js');
const SETUP_DOC = 'docs/runbook.md#first-time-setup';

class Failure extends Error {}

function fail(message) {
  throw new Failure(message);
}

function setOutput(name, value) {
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
}

function summary(line) {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
}

const WORKERS_DEV = '.workers.dev';

/**
 * Hides the public address in the rest of this job's log. Call it as soon as the host is known,
 * before any other output. Order: bare subdomain, host, URL.
 */
function maskAddress(host) {
  const values = [host, `https://${host}`];
  if (host.endsWith(WORKERS_DEV)) {
    values.unshift(host.slice(0, -WORKERS_DEV.length).split('.').pop());
  }
  for (const value of values) console.log(`::add-mask::${value}`);
}

/** For error texts from elsewhere (Cloudflare, Node), which may quote an address not yet masked. */
function hideHosts(text) {
  return String(text).replace(/[a-z0-9.-]+\.workers\.dev/gi, '***');
}

function parseArgs(argv) {
  const [command, ...rest] = argv;
  let env;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--env') env = rest[++i];
    else if (rest[i].startsWith('--env=')) env = rest[i].slice('--env='.length);
    else fail(`Unknown argument '${rest[i]}'`);
  }
  if (!ENVS.includes(env)) fail(`--env must be one of ${ENVS.join(', ')} (got '${env ?? ''}')`);
  return { command, env };
}

function credentials() {
  const token = process.env.CLOUDFLARE_API_TOKEN;
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!token || !account) {
    fail(
      `GitHub secrets CLOUDFLARE_API_TOKEN and/or CLOUDFLARE_ACCOUNT_ID are not set. See ${SETUP_DOC}.`,
    );
  }
  return { token, account };
}

function readEnvConfig(env) {
  const config = unstable_readConfig({ config: CONFIG, env });
  const db = (config.d1_databases ?? []).find((b) => b.binding === D1_BINDING);
  if (!config.name) fail(`${CONFIG}: env.${env} has no Worker name`);
  if (!db?.database_name) fail(`${CONFIG}: env.${env} has no D1 binding '${D1_BINDING}'`);
  return { workerName: config.name, db, requiredSecrets: config.secrets?.required ?? [] };
}

/** Calls the Cloudflare API. Returns { status, body } and never throws on HTTP errors. */
async function api(method, apiPath, body) {
  const { token } = credentials();
  const res = await fetch(`${API}${apiPath}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    // non-JSON body (e.g. an HTML error page); callers only look at the status then
  }
  return { status: res.status, body: json };
}

function apiErrors(res) {
  const errors = res.body?.errors ?? [];
  const text = errors.map((e) => `${e.code}: ${e.message}`).join('; ');
  return `HTTP ${res.status}${text ? ` (${text})` : ''}`;
}

function hasErrorCode(res, ...codes) {
  return (res.body?.errors ?? []).some((e) => codes.includes(e.code));
}

/** Runs the repo's pinned wrangler. `input` (if given) is passed on stdin, never on argv. */
function wrangler(args, { input } = {}) {
  const result = spawnSync(process.execPath, [WRANGLER_BIN, ...args], {
    input,
    encoding: 'utf8',
    stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'inherit'],
    env: { ...process.env, CI: process.env.CI ?? 'true' },
  });
  if (result.error) fail(`Could not run wrangler: ${result.error.message}`);
  return { code: result.status, stdout: result.stdout ?? '' };
}

// --- preflight --------------------------------------------------------------------------------

/** Returns the Worker's workers.dev host, already masked. */
async function workersDevHost(account, workerName) {
  const res = await api('GET', `/accounts/${account}/workers/subdomain`);
  if (res.status === 200 && res.body?.result?.subdomain) {
    const { subdomain } = res.body.result;
    // Also keeps odd characters out of the ::add-mask:: command. Never quote the value.
    if (!/^[a-z0-9-]+$/i.test(subdomain)) fail('Cloudflare returned an unexpected subdomain');
    const host = `${workerName}.${subdomain}${WORKERS_DEV}`;
    maskAddress(host);
    return host;
  }
  if (res.status === 404 || hasErrorCode(res, 10007)) {
    fail(
      'This Cloudflare account has no workers.dev subdomain yet. Log in to the Cloudflare ' +
        `dashboard and open "Workers & Pages" once; that creates it. See ${SETUP_DOC}.`,
    );
  }
  fail(
    `Could not read the workers.dev subdomain: ${apiErrors(res)}. Check that the API token has ` +
      `"Account Settings: Read" and "Workers Scripts: Edit" for this account. See ${SETUP_DOC}.`,
  );
}

async function preflight(env) {
  const { account } = credentials();
  const { workerName, db, requiredSecrets } = readEnvConfig(env);
  if (!requiredSecrets.includes(PEPPER)) {
    fail(`${CONFIG}: env.${env}.secrets.required must list ${PEPPER} (fail-closed deploys).`);
  }

  // User tokens verify at /user/tokens/verify, account-owned tokens at /accounts/:id/tokens/verify.
  let verify = await api('GET', '/user/tokens/verify');
  if (verify.status !== 200) verify = await api('GET', `/accounts/${account}/tokens/verify`);
  if (verify.status !== 200 || verify.body?.result?.status !== 'active') {
    fail(
      `CLOUDFLARE_API_TOKEN is not valid or not active (${apiErrors(verify)}). ` +
        `Create a new token and update the GitHub secret. See ${SETUP_DOC}.`,
    );
  }

  // Masks the address for the whole job, so `wrangler deploy` cannot show it later.
  await workersDevHost(account, workerName);
  console.log(
    `Preflight OK: env=${env}, Worker=${workerName}, D1=${db.database_name}, ` +
      'workers.dev subdomain exists',
  );
}

// --- d1 ---------------------------------------------------------------------------------------

async function findDatabases(account, name) {
  const found = [];
  const perPage = 10;
  for (let page = 1; page <= 100; page++) {
    const query = new URLSearchParams({ name, page: String(page), per_page: String(perPage) });
    const res = await api('GET', `/accounts/${account}/d1/database?${query}`);
    if (res.status !== 200 || !Array.isArray(res.body?.result)) {
      fail(`Could not list D1 databases: ${apiErrors(res)}. The token needs "D1: Edit".`);
    }
    found.push(...res.body.result.filter((d) => d.name === name));
    if (res.body.result.length < perPage) break;
  }
  return found;
}

async function resolveDatabase(account, name, { create = true } = {}) {
  let matches = await findDatabases(account, name);
  if (matches.length > 1) fail(`More than one D1 database is named '${name}'. Resolve by hand.`);
  if (matches.length === 1) {
    console.log(`D1 database '${name}' exists (${matches[0].uuid}); reusing it.`);
    return { id: matches[0].uuid, created: false };
  }
  if (!create) fail(`D1 database '${name}' does not exist. Deploy the environment first.`);

  console.log(`D1 database '${name}' does not exist yet; creating it in ${D1_LOCATION}.`);
  const res = await api('POST', `/accounts/${account}/d1/database`, {
    name,
    primary_location_hint: D1_LOCATION,
  });
  if (res.status === 200 && res.body?.result?.uuid) {
    console.log(`Created D1 database '${name}' (${res.body.result.uuid}).`);
    return { id: res.body.result.uuid, created: true };
  }
  if (hasErrorCode(res, 7502)) {
    // Created concurrently by someone else between our list and create: use that one.
    matches = await findDatabases(account, name);
    if (matches.length === 1) return { id: matches[0].uuid, created: false };
  }
  fail(`Could not create D1 database '${name}': ${apiErrors(res)}`);
}

async function d1(env, { create = true } = {}) {
  const { account } = credentials();
  const { db } = readEnvConfig(env);
  const { id, created } = await resolveDatabase(account, db.database_name, { create });
  if (!UUID.test(id)) fail(`Cloudflare returned an unexpected D1 id '${id}'`);

  const committed = db.database_id;
  if (UUID.test(committed ?? '')) {
    if (committed.toLowerCase() !== id.toLowerCase()) {
      fail(
        `${CONFIG} env.${env} pins database_id ${committed}, but the D1 database named ` +
          `'${db.database_name}' has id ${id}. Refusing to deploy against the wrong database.`,
      );
    }
    console.log(`${CONFIG} already pins the matching database_id.`);
  } else {
    // Replace the env's placeholder in the runner's working copy only (never committed by CI).
    const text = readFileSync(CONFIG, 'utf8');
    const needle = `"${committed}"`;
    const count = text.split(needle).length - 1;
    if (count !== 1)
      fail(`${CONFIG}: expected the placeholder ${needle} exactly once, found ${count}`);
    writeFileSync(CONFIG, text.replace(needle, `"${id}"`));
    const check = readEnvConfig(env).db.database_id;
    if (check !== id) fail(`Injecting the D1 id into ${CONFIG} failed (read back '${check}')`);
    console.log(`Injected database_id for env.${env} into the runner's ${CONFIG}.`);
  }

  setOutput('database_id', id);
  setOutput('database_name', db.database_name);
  summary(`- D1 \`${db.database_name}\`: ${created ? 'created now' : 'existing'} (\`${id}\`)`);
}

// --- pepper -----------------------------------------------------------------------------------

/**
 * Returns true/false only when Cloudflare is unambiguous. Both endpoints must answer 404 / "not
 * found" before we treat the Worker as missing; anything else fails closed.
 */
async function workerExists(account, workerName) {
  const notFound = (res) => res.status === 404 || hasErrorCode(res, 10007, 10090);
  const secrets = await api('GET', `/accounts/${account}/workers/scripts/${workerName}/secrets`);
  const service = await api('GET', `/accounts/${account}/workers/services/${workerName}`);
  if (secrets.status === 200 && service.status === 200) return true;
  if (notFound(secrets) && notFound(service)) return false;
  fail(
    `Could not tell whether Worker '${workerName}' exists (secrets: ${apiErrors(secrets)}, ` +
      `service: ${apiErrors(service)}). Not touching ${PEPPER}.`,
  );
}

function listSecretNames(env) {
  const res = wrangler(['secret', 'list', '--format', 'json', '--env', env, '--config', CONFIG]);
  if (res.code !== 0)
    fail(`wrangler secret list failed (exit ${res.code}). Not touching ${PEPPER}.`);
  const start = res.stdout.indexOf('[');
  let parsed;
  try {
    parsed = JSON.parse(res.stdout.slice(start));
  } catch {
    parsed = undefined;
  }
  if (start < 0 || !Array.isArray(parsed)) {
    fail(`Could not parse 'wrangler secret list' output. Not touching ${PEPPER}.`);
  }
  return parsed.map((s) => s.name);
}

async function pepperIsSet(env) {
  const { account } = credentials();
  const { workerName } = readEnvConfig(env);
  const exists = await workerExists(account, workerName);
  return { workerName, exists, present: exists && listSecretNames(env).includes(PEPPER) };
}

async function pepper(env) {
  const { workerName, exists, present } = await pepperIsSet(env);
  if (present) {
    console.log(`${PEPPER} is already set on '${workerName}'; keeping it (never rotated by CI).`);
    setOutput('status', 'kept');
    summary(`- \`${PEPPER}\` on \`${workerName}\`: already set, kept`);
    return;
  }

  if (!exists) {
    console.log(
      `Worker '${workerName}' does not exist yet. wrangler creates an empty placeholder Worker ` +
        `that serves nothing, attaches ${PEPPER} to it, and the next step deploys the real code.`,
    );
  }
  console.log(`${PEPPER} is not set on '${workerName}'; generating a new random value.`);
  let value = randomBytes(32).toString('base64url');
  // Mask before anything else could print it. The value is only ever passed on stdin.
  console.log(`::add-mask::${value}`);
  const res = wrangler(['secret', 'put', PEPPER, '--env', env, '--config', CONFIG], {
    input: value,
  });
  value = undefined;
  if (res.code !== 0) fail(`wrangler secret put ${PEPPER} failed (exit ${res.code})`);
  // wrangler's output never contains the value; show it for traceability.
  process.stdout.write(res.stdout);

  if (!listSecretNames(env).includes(PEPPER)) fail(`${PEPPER} is still missing after secret put`);
  console.log(`${PEPPER} set on '${workerName}'. Its value cannot be read back by anyone.`);
  setOutput('status', 'created');
  summary(`- \`${PEPPER}\` on \`${workerName}\`: was missing, generated and set now`);
}

async function pepperVerify(env) {
  const { workerName, present } = await pepperIsSet(env);
  if (!present) fail(`${PEPPER} is missing on '${workerName}' after the deploy`);
  console.log(`${PEPPER} is present on '${workerName}'.`);
}

// --- url --------------------------------------------------------------------------------------

function urlFromWranglerOutput() {
  const file = process.env.WRANGLER_OUTPUT_FILE_PATH;
  if (!file || !existsSync(file)) return undefined;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    if (entry.type === 'deploy' && Array.isArray(entry.targets) && entry.targets.length) {
      const target = entry.targets.find((t) => t.includes('.workers.dev')) ?? entry.targets[0];
      return target.startsWith('http') ? target : `https://${target}`;
    }
  }
  return undefined;
}

async function resolveUrl(env) {
  const { account } = credentials();
  const { workerName } = readEnvConfig(env);
  let resolved = urlFromWranglerOutput();
  let source = 'wrangler deploy output';
  if (!resolved) {
    resolved = `https://${await workersDevHost(account, workerName)}`;
    source = 'Cloudflare API (workers.dev subdomain)';
  }
  resolved = resolved.replace(/\/+$/, '');
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(resolved)) {
    fail(`Unexpected deploy URL (from ${source}); not shown, because this log may be public`);
  }
  maskAddress(resolved.slice('https://'.length));
  return { resolved, source };
}

async function url(env) {
  const { resolved, source } = await resolveUrl(env);
  setOutput('url', resolved);
  console.log(`Resolved the ${env} URL (from ${source}). It is masked in this log.`);
}

// --- admin-code -------------------------------------------------------------------------------

const ADMIN_CODE_ARTIFACT = 'admin-setup-code';

/** Shows a code as "ABCD EFGH JKMN", which is what the parent types (/setup ignores spaces). */
function spaced(code) {
  return normalizeCode(code).replace(/(.{4})(?=.)/g, '$1 ');
}

const PURPOSE_TEXT = {
  bootstrap: {
    title: 'Admin setup code',
    next: 'Open the link, type the code, then choose a nickname and a 6 to 8 digit PIN.',
  },
  recovery: {
    title: 'Admin recovery code',
    next:
      'Open the link, type the code and your existing username, then choose a new 6 to 8 ' +
      'digit PIN. All your other sign-ins end.',
  },
};

const NON_PUBLIC_VISIBILITIES = ['private', 'internal'];

function isNonPublic(value) {
  return NON_PUBLIC_VISIBILITIES.includes(
    String(value ?? '')
      .trim()
      .toLowerCase(),
  );
}

/**
 * TASK-0058 / TASK-0060: true when a code written to the job summary or an artifact could be
 * read by the public. A GitHub Actions run counts as safe only when BOTH the live API value
 * (REPO_VISIBILITY_LIVE) and the event value (REPO_VISIBILITY) are private/internal.
 */
function codeOutputIsPublic(environ = process.env) {
  if (environ.GITHUB_ACTIONS !== 'true') return false;
  return !(isNonPublic(environ.REPO_VISIBILITY_LIVE) && isNonPublic(environ.REPO_VISIBILITY));
}

async function adminCode(env, purpose = 'bootstrap') {
  credentials();
  const text = PURPOSE_TEXT[purpose];
  if (!text) fail(`Unknown setup code purpose '${purpose}'`);
  if (codeOutputIsPublic()) {
    setOutput('status', 'public-repo');
    const why =
      `${text.title} (${env}): not generated, because this repository is not private ` +
      `(live API visibility='${process.env.REPO_VISIBILITY_LIVE ?? ''}', ` +
      `event visibility='${process.env.REPO_VISIBILITY ?? ''}'), so the job summary and ` +
      'artifacts are public. See docs/runbook.md and team/reports/public-repo-audit.md.';
    summary(`- ${why}`);
    if (purpose === 'recovery') fail(why);
    console.log(`::warning::${why}`);
    return;
  }
  const outDir =
    process.env.ADMIN_CODE_DIR ||
    path.join(process.env.RUNNER_TEMP || os.tmpdir(), ADMIN_CODE_ARTIFACT);
  // Resolve the link first: once a code is stored, nothing may fail before it is delivered.
  const link = setupUrl((await resolveUrl(env)).resolved);
  let result;
  try {
    result = issueSetupCode({ env, purpose, run: (args) => wrangler(args) });
  } catch (err) {
    fail(`${text.title}: ${err?.message ?? err}`);
  }
  setOutput('status', result.status);

  if (result.status === 'no-table') {
    console.log('Table admin_setup_codes does not exist; no admin setup code generated.');
    summary(
      `- ${text.title}: skipped, table \`admin_setup_codes\` does not exist in this database`,
    );
    return;
  }
  if (result.status === 'admin-exists') {
    console.log(`${env} already has ${result.admins} admin(s); no admin setup code generated.`);
    summary(`- Admin setup code: not needed, ${env} already has an admin`);
    return;
  }
  if (result.status === 'code-live') {
    console.log(`A setup code for ${env} is valid until ${result.expiresAt}; none generated.`);
    summary(
      `- Admin setup code: not generated, an earlier code is valid until ${result.expiresAt} ` +
        `(see the \`${ADMIN_CODE_ARTIFACT}\` artifact of the run that made it)`,
    );
    return;
  }
  if (result.status !== 'created') fail(`${text.title}: unexpected status '${result.status}'`);

  let { code } = result;
  // Mask before anything else could print it, in the shown and the normalised form, so the runner
  // hides it in every later log line. The code itself is never written to the log.
  console.log(`::add-mask::${code}`);
  console.log(`::add-mask::${normalizeCode(code)}`);

  mkdirSync(outDir, { recursive: true });
  writeFileSync(
    path.join(outDir, `${ADMIN_CODE_ARTIFACT}.txt`),
    [
      `Environment: ${env}`,
      `Setup link:  ${link}`,
      `Purpose:     ${purpose}`,
      `Code:        ${code}`,
      `Valid until: ${result.expiresAt} (24 hours, works once)`,
      '',
      text.next,
      '',
    ].join('\n'),
    { mode: 0o600 },
  );
  // The summary shows the code with spaces instead of dashes. That form does not match the masked
  // strings above, so it stays readable in the summary. /setup ignores spaces and dashes.
  summary(
    [
      '',
      `### ${text.title} (${env})`,
      '',
      `Open <${link}> and enter this code: **\`${spaced(code)}\`**`,
      '',
      text.next,
      '',
      `It works once and is valid until ${result.expiresAt}. ` +
        `It is also in the 1-day artifact \`${ADMIN_CODE_ARTIFACT}\`.`,
      '',
    ].join('\n'),
  );
  code = undefined;
  setOutput('artifact_dir', outDir);
  console.log(
    `Generated a ${purpose} setup code for ${env} (valid until ${result.expiresAt}). ` +
      `It is in the job summary and the '${ADMIN_CODE_ARTIFACT}' artifact, not in this log.`,
  );
}

// --- main -------------------------------------------------------------------------------------

const COMMANDS = {
  preflight,
  d1,
  'd1-existing': (env) => d1(env, { create: false }),
  pepper,
  'pepper-verify': pepperVerify,
  url,
  'admin-code': (env) => adminCode(env, 'bootstrap'),
  'admin-recovery-code': (env) => adminCode(env, 'recovery'),
};

try {
  const { command, env } = parseArgs(process.argv.slice(2));
  const run = COMMANDS[command];
  if (!run) fail(`Unknown command '${command}'. Use one of: ${Object.keys(COMMANDS).join(', ')}`);
  await run(env);
} catch (err) {
  if (err instanceof Failure) {
    console.log(`::error::${hideHosts(err.message)}`);
  } else {
    console.log(`::error::Unexpected error: ${hideHosts(err?.message ?? err)}`);
  }
  process.exit(1);
}

// Unit tests for scripts/admin-code.mjs and `cf-deploy.mjs admin-code` / `admin-recovery-code`
// (TASK-0013, TASK-0010, ADR-0003).
// Run with `npm run test:scripts` (also part of `npm test`). wrangler is replaced by
// scripts/testing/fake-d1.mjs, which runs the SQL on a real SQLite file with all migrations.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, beforeEach, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  CODE_TTL_MS,
  CROCKFORD,
  d1Args,
  generateCode,
  hashCode,
  issueSetupCode,
  normalizeCode,
  parseArgs,
  parseD1Json,
  setupUrl,
} from './admin-code.mjs';
import { createDatabase, executeD1 } from './testing/fake-d1.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CODE_RE = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;
const NOW = new Date('2026-11-26T12:00:00.000Z');
const PIN_HASH = 'pbkdf2-sha256$10000$AAAAAAAAAAAAAAAAAAAAAA==$' + 'A'.repeat(43) + '=';

const tmp = mkdtempSync(join(tmpdir(), 'admin-code-test-'));
const handles = [];
after(() => {
  for (const h of handles) h.close();
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
});

let n = 0;
function freshDb() {
  const path = join(tmp, `d1-${++n}.sqlite`);
  const db = createDatabase(path);
  handles.push(db);
  return { path, db, run: (args) => executeD1(path, args), calls: () => readCalls(path) };
}
function readCalls(path) {
  try {
    return readFileSync(`${path}.calls.jsonl`, 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map(JSON.parse);
  } catch {
    return [];
  }
}
function addAdmin(db) {
  db.prepare(
    "INSERT INTO users (username, pin_hash, role, language, created_at, updated_at) VALUES ('mum', ?, 'admin', 'en', ?, ?)",
  ).run(PIN_HASH, NOW.toISOString(), NOW.toISOString());
}
function codes(db) {
  return db
    .prepare('SELECT * FROM admin_setup_codes ORDER BY created_at')
    .all()
    .map((r) => ({ ...r }));
}

describe('generateCode', () => {
  test('is XXXX-XXXX-XXXX in Crockford base32', () => {
    for (let i = 0; i < 500; i++) assert.match(generateCode(), CODE_RE);
  });

  test('maps each random byte to its low 5 bits (60 bits, uniform)', () => {
    const bytes = Uint8Array.from([0, 1, 31, 32, 33, 63, 64, 95, 96, 224, 255, 18]);
    assert.equal(
      generateCode(() => bytes),
      '01Z0-1Z0Z-00ZJ',
    );
    assert.equal(CROCKFORD.length, 32);
    assert.doesNotMatch(CROCKFORD, /[ILOU]/);
  });

  test('uses every symbol and repeats nothing in practice', () => {
    const seen = new Set();
    const all = new Set();
    for (let i = 0; i < 2000; i++) {
      const c = generateCode();
      seen.add(c);
      for (const ch of normalizeCode(c)) all.add(ch);
    }
    assert.equal(seen.size, 2000);
    assert.equal(all.size, 32);
  });

  test('refuses a short random source', () => {
    assert.throws(() => generateCode(() => new Uint8Array(4)), /too few bytes/);
  });
});

describe('normalizeCode / hashCode', () => {
  test('ignores case, dashes (also Unicode dashes) and whitespace', () => {
    assert.equal(normalizeCode(' abcd-efgh 1234\t'), 'ABCDEFGH1234');
    assert.equal(normalizeCode('ab-cd--ef gh-jk mn'), 'ABCDEFGHJKMN');
    assert.equal(normalizeCode('7K3M–Q9TX B2HD'), '7K3MQ9TXB2HD');
  });

  test('reads the Crockford look-alikes O as 0 and I/L as 1', () => {
    assert.equal(normalizeCode('oOiI-lL00-1111'), '001111001111');
  });

  test('rejects anything that is not 12 Crockford characters', () => {
    for (const bad of [
      '',
      'ABCD-EFGH',
      'ABCD-EFGH-JKMNP',
      'ABCD-EFGH-JKMU',
      'ABCD_EFGH_JKMN',
      42,
    ]) {
      assert.equal(normalizeCode(bad), null, String(bad));
    }
    assert.equal(normalizeCode('A'.repeat(12) + ' '.repeat(60)), null);
    assert.throws(() => hashCode('nope'), /not a setup code/);
  });

  test('hash is lowercase hex sha256 of the normalised code', () => {
    const expected = createHash('sha256').update('7K3M9QX2ABCD').digest('hex');
    assert.equal(hashCode('7K3M-9QX2-ABCD'), expected);
    assert.equal(hashCode('7k3m 9qx2 abcd'), expected);
    assert.equal(hashCode('7K3M-9QX2-ABCD'), hashCode('7K3M 9QX2 ABCD'));
    assert.match(expected, /^[0-9a-f]{64}$/);
  });

  // The Worker redeems with src/shared/setup-code.ts (developer, same spec). Once that file is on
  // this branch, both implementations must agree exactly; before that the test is skipped.
  const shared = join(ROOT, 'src', 'shared', 'setup-code.ts');
  test(
    'matches src/shared/setup-code.ts (generation, normalisation, hash)',
    { skip: existsSync(shared) ? false : 'src/shared/setup-code.ts is not on this branch yet' },
    async () => {
      const ts = await import(pathToFileURL(shared).href);
      assert.equal(ts.SETUP_CODE_ALPHABET, CROCKFORD);
      assert.equal(ts.SETUP_CODE_TTL_MS, CODE_TTL_MS);
      for (let i = 0; i < 300; i++) {
        const bytes = randomBytes(12);
        const mine = generateCode(() => Uint8Array.from(bytes));
        const theirs = ts.generateSetupCode((buf) => {
          buf.set(bytes);
          return buf;
        });
        assert.equal(mine, theirs);
        assert.equal(hashCode(mine), await ts.hashSetupCode(mine));
        assert.equal(hashCode(mine.toLowerCase()), await ts.hashSetupCode(mine.toLowerCase()));
      }
      const inputs = [
        ' abcd-efgh 1234\t',
        'oOiI-lL00-1111',
        '7K3M–Q9TX B2HD',
        'ABCD-EFGH',
        'ABCD-EFGH-JKMU',
        '',
        42,
        'A'.repeat(65),
      ];
      for (const input of inputs) {
        assert.equal(normalizeCode(input), ts.normalizeSetupCode(input), JSON.stringify(input));
      }
    },
  );

  test('setupUrl appends /setup once', () => {
    assert.equal(setupUrl('https://x.workers.dev/'), 'https://x.workers.dev/setup');
    assert.equal(setupUrl('http://localhost:5173'), 'http://localhost:5173/setup');
  });
});

describe('parseArgs / d1Args / parseD1Json', () => {
  test('accepts env and purpose in both forms', () => {
    assert.deepEqual(parseArgs(['--env', 'local']), { env: 'local', purpose: 'bootstrap' });
    assert.deepEqual(parseArgs(['--env=staging', '--purpose=bootstrap']), {
      env: 'staging',
      purpose: 'bootstrap',
    });
    assert.deepEqual(parseArgs(['--env', 'production', '--purpose', 'recovery']), {
      env: 'production',
      purpose: 'recovery',
    });
  });

  test('rejects unknown env, purpose and arguments', () => {
    assert.throws(() => parseArgs([]), /--env must be one of/);
    assert.throws(() => parseArgs(['--env', 'prod']), /--env must be one of/);
    assert.throws(() => parseArgs(['--env', 'local', '--purpose', 'reset']), /--purpose must be/);
    assert.throws(() => parseArgs(['--env', 'local', '--remote']), /Unknown argument/);
  });

  test('local uses --local without --env; remote envs use --remote --env', () => {
    const local = d1Args('local', 'SELECT 1');
    assert.deepEqual(local.slice(0, 4), ['d1', 'execute', 'DB', '--local']);
    assert.ok(!local.includes('--env') && !local.includes('--remote'));
    const staging = d1Args('staging', 'SELECT 1');
    assert.deepEqual(staging.slice(3, 6), ['--remote', '--env', 'staging']);
    for (const args of [local, staging]) {
      assert.equal(args[args.indexOf('--config') + 1], 'wrangler.jsonc');
      assert.ok(args.includes('--json'));
      assert.equal(args.at(-1), 'SELECT 1');
    }
  });

  test('parses wrangler JSON, also after a banner line, and rejects failures', () => {
    const body = JSON.stringify([{ results: [{ n: 1 }], success: true }]);
    assert.deepEqual(parseD1Json(`wrangler 4\n${body}`), [[{ n: 1 }]]);
    assert.throws(() => parseD1Json('nope'), /Could not read/);
    assert.throws(() => parseD1Json('[{"success":false}]'), /Could not read/);
  });
});

describe('issueSetupCode (against a SQLite D1 with all migrations)', () => {
  let d;
  beforeEach(() => {
    d = freshDb();
  });

  test('zero admins: creates a code, stores only its hash with a 24 h expiry', () => {
    const result = issueSetupCode({ env: 'local', run: d.run, now: NOW });
    assert.equal(result.status, 'created');
    assert.match(result.code, CODE_RE);
    assert.equal(result.expiresAt, new Date(NOW.getTime() + CODE_TTL_MS).toISOString());
    assert.deepEqual(codes(d.db), [
      {
        code_hash: hashCode(result.code),
        purpose: 'bootstrap',
        created_at: NOW.toISOString(),
        expires_at: '2026-11-27T12:00:00.000Z',
      },
    ]);
  });

  test('the code never reaches the wrangler command line, only its hash', () => {
    const { code } = issueSetupCode({ env: 'staging', run: d.run, now: NOW });
    const argv = JSON.stringify(d.calls());
    assert.ok(!argv.includes(code));
    assert.ok(!argv.includes(normalizeCode(code)));
    assert.ok(!argv.toLowerCase().includes(normalizeCode(code).toLowerCase()));
    assert.ok(argv.includes(hashCode(code)));
    for (const args of d.calls())
      assert.deepEqual(args.slice(3, 6), ['--remote', '--env', 'staging']);
    assert.ok(argv.includes("SELECT COUNT(*) AS n FROM users WHERE role='admin'"));
  });

  test('deletes every other (expired, either purpose) code', () => {
    const ins = d.db.prepare('INSERT INTO admin_setup_codes VALUES (?, ?, ?, ?)');
    ins.run('a'.repeat(64), 'bootstrap', '2026-11-20T00:00:00.000Z', '2026-11-21T00:00:00.000Z');
    ins.run('b'.repeat(64), 'recovery', '2026-11-25T11:00:00.000Z', '2026-11-26T11:00:00.000Z');
    const { code } = issueSetupCode({ env: 'local', run: d.run, now: NOW });
    assert.deepEqual(
      codes(d.db).map((r) => r.code_hash),
      [hashCode(code)],
    );
  });

  test('a live recovery code is not replaced by a bootstrap code (TASK-0010)', () => {
    const ins = d.db.prepare('INSERT INTO admin_setup_codes VALUES (?, ?, ?, ?)');
    ins.run('b'.repeat(64), 'recovery', '2026-11-26T11:00:00.000Z', '2026-11-27T11:00:00.000Z');
    assert.deepEqual(issueSetupCode({ env: 'local', run: d.run, now: NOW }), {
      status: 'code-live',
      expiresAt: '2026-11-27T11:00:00.000Z',
    });
    assert.deepEqual(
      codes(d.db).map((r) => r.code_hash),
      ['b'.repeat(64)],
    );
  });

  test('an admin exists: generates nothing', () => {
    addAdmin(d.db);
    assert.deepEqual(issueSetupCode({ env: 'local', run: d.run, now: NOW }), {
      status: 'admin-exists',
      admins: 1,
    });
    assert.equal(codes(d.db).length, 0);
  });

  test('a live bootstrap code exists: generates nothing and keeps it', () => {
    const first = issueSetupCode({ env: 'local', run: d.run, now: NOW });
    const later = new Date(NOW.getTime() + 60_000);
    assert.deepEqual(issueSetupCode({ env: 'local', run: d.run, now: later }), {
      status: 'code-live',
      expiresAt: first.expiresAt,
    });
    assert.deepEqual(
      codes(d.db).map((r) => r.code_hash),
      [hashCode(first.code)],
    );
  });

  test('an expired code is replaced by a new one', () => {
    const first = issueSetupCode({ env: 'local', run: d.run, now: NOW });
    const dayLater = new Date(NOW.getTime() + CODE_TTL_MS);
    const second = issueSetupCode({ env: 'local', run: d.run, now: dayLater });
    assert.equal(second.status, 'created');
    assert.notEqual(second.code, first.code);
    assert.deepEqual(
      codes(d.db).map((r) => r.code_hash),
      [hashCode(second.code)],
    );
  });

  test('no admin_setup_codes table: skips without touching anything else', () => {
    d.db.exec('DROP TABLE admin_setup_codes');
    assert.deepEqual(issueSetupCode({ env: 'local', run: d.run, now: NOW }), {
      status: 'no-table',
    });
    assert.equal(d.calls().length, 1);
  });

  test('a failing wrangler call is an error, not a silent skip', () => {
    const run = () => ({ code: 1, stdout: '' });
    assert.throws(() => issueSetupCode({ env: 'local', run, now: NOW }), /exit 1/);
  });
});

describe('issueSetupCode purpose recovery (TASK-0010)', () => {
  let d;
  beforeEach(() => {
    d = freshDb();
  });

  test('creates a recovery code even when an admin exists', () => {
    addAdmin(d.db);
    const result = issueSetupCode({ env: 'local', purpose: 'recovery', run: d.run, now: NOW });
    assert.equal(result.status, 'created');
    assert.match(result.code, CODE_RE);
    assert.deepEqual(codes(d.db), [
      {
        code_hash: hashCode(result.code),
        purpose: 'recovery',
        created_at: NOW.toISOString(),
        expires_at: '2026-11-27T12:00:00.000Z',
      },
    ]);
  });

  test('also with zero admins', () => {
    const result = issueSetupCode({ env: 'local', purpose: 'recovery', run: d.run, now: NOW });
    assert.equal(result.status, 'created');
    assert.equal(codes(d.db)[0].purpose, 'recovery');
  });

  test('replaces any older unused code, live or not, of either purpose', () => {
    const boot = issueSetupCode({ env: 'local', run: d.run, now: NOW });
    addAdmin(d.db);
    const first = issueSetupCode({ env: 'local', purpose: 'recovery', run: d.run, now: NOW });
    const later = new Date(NOW.getTime() + 60_000);
    const second = issueSetupCode({ env: 'local', purpose: 'recovery', run: d.run, now: later });
    assert.equal(second.status, 'created');
    assert.equal(new Set([boot.code, first.code, second.code]).size, 3);
    assert.deepEqual(
      codes(d.db).map((r) => r.code_hash),
      [hashCode(second.code)],
    );
  });

  test('the code never reaches the wrangler command line, only its hash', () => {
    addAdmin(d.db);
    const { code } = issueSetupCode({
      env: 'production',
      purpose: 'recovery',
      run: d.run,
      now: NOW,
    });
    const argv = JSON.stringify(d.calls());
    assert.ok(!argv.includes(code));
    assert.ok(!argv.toLowerCase().includes(normalizeCode(code).toLowerCase()));
    assert.ok(argv.includes(hashCode(code)));
    for (const args of d.calls())
      assert.deepEqual(args.slice(3, 6), ['--remote', '--env', 'production']);
    // No admin count: recovery does not depend on it.
    assert.ok(!argv.includes('FROM users'));
  });

  test('no admin_setup_codes table: skips', () => {
    d.db.exec('DROP TABLE admin_setup_codes');
    assert.deepEqual(issueSetupCode({ env: 'local', purpose: 'recovery', run: d.run, now: NOW }), {
      status: 'no-table',
    });
  });
});

describe('cf-deploy.mjs admin-code (CI step, fake wrangler binary)', () => {
  const CF_DEPLOY = join(ROOT, '.github', 'scripts', 'cf-deploy.mjs');
  const URL_ = 'https://skillquest-staging.example.workers.dev';

  function setup() {
    const dir = mkdtempSync(join(tmp, 'cf-'));
    copyFileSync(join(ROOT, 'wrangler.jsonc'), join(dir, 'wrangler.jsonc'));
    const bin = join(dir, 'node_modules', 'wrangler', 'bin');
    mkdirSync(bin, { recursive: true });
    const fake = pathToFileURL(join(ROOT, 'scripts', 'testing', 'fake-d1.mjs')).href;
    writeFileSync(
      join(bin, 'wrangler.js'),
      `import { executeD1 } from ${JSON.stringify(fake)};\n` +
        'const r = executeD1(process.env.FAKE_D1_DB, process.argv.slice(2));\n' +
        'process.stdout.write(r.stdout); process.exitCode = r.code;\n',
    );
    const deployOut = join(dir, 'wrangler-output.ndjson');
    writeFileSync(deployOut, JSON.stringify({ type: 'deploy', targets: [URL_] }) + '\n');
    const db = join(dir, 'd1.sqlite');
    const handle = createDatabase(db);
    handles.push(handle);
    const files = {
      summary: join(dir, 'summary.md'),
      output: join(dir, 'output.txt'),
      codeDir: join(dir, 'code'),
    };
    for (const f of [files.summary, files.output]) writeFileSync(f, '');
    // TASK-0058: by default the run looks like a GitHub Actions run in a PRIVATE repo, so the
    // results do not depend on whether the test itself runs in CI. Tests override `extra`.
    const run = (
      command = 'admin-code',
      extra = {
        GITHUB_ACTIONS: 'true',
        REPO_VISIBILITY: 'private',
        REPO_VISIBILITY_LIVE: 'private',
      },
    ) =>
      spawnSync(process.execPath, [CF_DEPLOY, command, '--env', 'staging'], {
        cwd: dir,
        encoding: 'utf8',
        env: {
          ...process.env,
          CLOUDFLARE_API_TOKEN: 'test-token',
          CLOUDFLARE_ACCOUNT_ID: 'test-account',
          CLOUDFLARE_API_BASE_URL: 'http://127.0.0.1:9',
          WRANGLER_OUTPUT_FILE_PATH: deployOut,
          GITHUB_STEP_SUMMARY: files.summary,
          GITHUB_OUTPUT: files.output,
          ADMIN_CODE_DIR: files.codeDir,
          FAKE_D1_DB: db,
          GITHUB_ACTIONS: '',
          REPO_VISIBILITY: '',
          REPO_VISIBILITY_LIVE: '',
          ...extra,
        },
      });
    return { dir, db: handle, dbPath: db, files, run };
  }

  test('zero admins: masks the code, never logs it, writes summary + artifact file', () => {
    const s = setup();
    const res = s.run();
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const artifact = readFileSync(join(s.files.codeDir, 'admin-setup-code.txt'), 'utf8');
    const code = /Code: +(\S+)/.exec(artifact)?.[1];
    assert.match(code, CODE_RE);
    assert.match(artifact, new RegExp(`Setup link: +${URL_}/setup`));
    assert.equal(codes(s.db)[0].code_hash, hashCode(code));

    // Log: only the two ::add-mask:: lines contain the code, and they come first.
    const lines = (res.stdout + res.stderr).split(/\r?\n/);
    // BUG-0045: the address is masked before any other output.
    assert.deepEqual(
      lines.slice(0, 3),
      ['example', URL_.slice('https://'.length), URL_].map((v) => `::add-mask::${v}`),
    );
    const leaking = lines.filter((l) => l.includes(code) || l.includes(normalizeCode(code)));
    assert.deepEqual(leaking, [`::add-mask::${code}`, `::add-mask::${normalizeCode(code)}`]);
    assert.ok(
      lines.indexOf(`::add-mask::${code}`) < lines.findIndex((l) => l.includes('Generated')),
    );

    const summary = readFileSync(s.files.summary, 'utf8');
    const spacedCode = normalizeCode(code).replace(/(.{4})(?=.)/g, '$1 ');
    assert.ok(summary.includes(`${URL_}/setup`));
    assert.ok(summary.includes(spacedCode));
    assert.ok(!summary.includes(code) && !summary.includes(normalizeCode(code)));
    assert.match(readFileSync(s.files.output, 'utf8'), /^status=created$/m);
    assert.ok(!readFileSync(s.files.output, 'utf8').includes(normalizeCode(code)));
  });

  test('second deploy while the code is live: no new code, summary says so', () => {
    const s = setup();
    assert.equal(s.run().status, 0);
    rmSync(s.files.codeDir, { recursive: true });
    writeFileSync(s.files.output, '');
    const res = s.run();
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(readFileSync(s.files.output, 'utf8'), /^status=code-live$/m);
    assert.match(readFileSync(s.files.summary, 'utf8'), /earlier code is valid until/);
    assert.equal(codes(s.db).length, 1);
  });

  test('admin exists: no code, no artifact file', () => {
    const s = setup();
    addAdmin(s.db);
    const res = s.run();
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(readFileSync(s.files.output, 'utf8'), /^status=admin-exists$/m);
    assert.match(readFileSync(s.files.summary, 'utf8'), /not needed, staging already has an admin/);
    assert.throws(() => readFileSync(join(s.files.codeDir, 'admin-setup-code.txt')));
  });

  test('migration not applied yet: skips with a summary note and exit 0', () => {
    const s = setup();
    s.db.exec('DROP TABLE admin_setup_codes');
    const res = s.run();
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(readFileSync(s.files.output, 'utf8'), /^status=no-table$/m);
    assert.match(readFileSync(s.files.summary, 'utf8'), /skipped, table `admin_setup_codes`/);
  });

  test('D1 error fails the step with ::error::', () => {
    const s = setup();
    s.db.exec('DROP TABLE users');
    const res = s.run();
    assert.equal(res.status, 1);
    assert.match(res.stdout, /::error::Admin setup code: wrangler d1 execute failed/);
  });

  test('admin-recovery-code: makes a recovery code although an admin exists; masked, never logged', () => {
    const s = setup();
    addAdmin(s.db);
    const first = s.run();
    assert.equal(first.status, 0, first.stdout + first.stderr);
    assert.match(readFileSync(s.files.output, 'utf8'), /^status=admin-exists$/m);
    writeFileSync(s.files.summary, '');
    writeFileSync(s.files.output, '');

    const res = s.run('admin-recovery-code');
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const artifact = readFileSync(join(s.files.codeDir, 'admin-setup-code.txt'), 'utf8');
    const code = /Code: +(\S+)/.exec(artifact)?.[1];
    assert.match(code, CODE_RE);
    assert.match(artifact, /Purpose: +recovery/);
    assert.match(artifact, /existing username/);
    assert.match(artifact, new RegExp(`Setup link: +${URL_}/setup`));
    const rows = codes(s.db);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].code_hash, hashCode(code));
    assert.equal(rows[0].purpose, 'recovery');

    const lines = (res.stdout + res.stderr).split(/\r?\n/);
    // BUG-0045: the address is masked before any other output.
    assert.deepEqual(
      lines.slice(0, 3),
      ['example', URL_.slice('https://'.length), URL_].map((v) => `::add-mask::${v}`),
    );
    const leaking = lines.filter((l) => l.includes(code) || l.includes(normalizeCode(code)));
    assert.deepEqual(leaking, [`::add-mask::${code}`, `::add-mask::${normalizeCode(code)}`]);

    const summary = readFileSync(s.files.summary, 'utf8');
    assert.match(summary, /### Admin recovery code \(staging\)/);
    assert.ok(summary.includes(normalizeCode(code).replace(/(.{4})(?=.)/g, '$1 ')));
    assert.ok(!summary.includes(code) && !summary.includes(normalizeCode(code)));
    assert.match(readFileSync(s.files.output, 'utf8'), /^status=created$/m);
  });

  test('admin-recovery-code: replaces a live code, so only the newest one works', () => {
    const s = setup();
    assert.equal(s.run('admin-recovery-code').status, 0);
    const older = codes(s.db)[0].code_hash;
    rmSync(s.files.codeDir, { recursive: true });
    assert.equal(s.run('admin-recovery-code').status, 0);
    assert.equal(codes(s.db).length, 1);
    assert.notEqual(codes(s.db)[0].code_hash, older);
  });
});

describe('cf-deploy.mjs admin codes in a public repo (TASK-0058)', () => {
  // Re-uses the fake-wrangler setup of the block above through a tiny copy of its runner.
  const CF_DEPLOY = join(ROOT, '.github', 'scripts', 'cf-deploy.mjs');

  function setup() {
    const dir = mkdtempSync(join(tmp, 'cf-pub-'));
    copyFileSync(join(ROOT, 'wrangler.jsonc'), join(dir, 'wrangler.jsonc'));
    const bin = join(dir, 'node_modules', 'wrangler', 'bin');
    mkdirSync(bin, { recursive: true });
    const fake = pathToFileURL(join(ROOT, 'scripts', 'testing', 'fake-d1.mjs')).href;
    writeFileSync(
      join(bin, 'wrangler.js'),
      `import { executeD1 } from ${JSON.stringify(fake)};\n` +
        'const r = executeD1(process.env.FAKE_D1_DB, process.argv.slice(2));\n' +
        'process.stdout.write(r.stdout); process.exitCode = r.code;\n',
    );
    const deployOut = join(dir, 'wrangler-output.ndjson');
    writeFileSync(
      deployOut,
      JSON.stringify({
        type: 'deploy',
        targets: ['https://skillquest-staging.example.workers.dev'],
      }) + '\n',
    );
    const db = join(dir, 'd1.sqlite');
    const handle = createDatabase(db);
    handles.push(handle);
    const files = {
      summary: join(dir, 'summary.md'),
      output: join(dir, 'output.txt'),
      codeDir: join(dir, 'code'),
    };
    for (const f of [files.summary, files.output]) writeFileSync(f, '');
    const run = (command, extra) =>
      spawnSync(process.execPath, [CF_DEPLOY, command, '--env', 'staging'], {
        cwd: dir,
        encoding: 'utf8',
        env: {
          ...process.env,
          CLOUDFLARE_API_TOKEN: 'test-token',
          CLOUDFLARE_ACCOUNT_ID: 'test-account',
          CLOUDFLARE_API_BASE_URL: 'http://127.0.0.1:9',
          WRANGLER_OUTPUT_FILE_PATH: deployOut,
          GITHUB_STEP_SUMMARY: files.summary,
          GITHUB_OUTPUT: files.output,
          ADMIN_CODE_DIR: files.codeDir,
          FAKE_D1_DB: db,
          GITHUB_ACTIONS: '',
          REPO_VISIBILITY: '',
          REPO_VISIBILITY_LIVE: '',
          ...extra,
        },
      });
    return { db: handle, files, run };
  }

  for (const visibility of ['public', '', 'something-else']) {
    test(`admin-code with visibility '${visibility}': no code stored, no artifact, exit 0`, () => {
      const s = setup();
      const res = s.run('admin-code', {
        GITHUB_ACTIONS: 'true',
        REPO_VISIBILITY: visibility,
        REPO_VISIBILITY_LIVE: visibility,
      });
      assert.equal(res.status, 0, res.stdout + res.stderr);
      assert.match(readFileSync(s.files.output, 'utf8'), /^status=public-repo$/m);
      assert.match(
        readFileSync(s.files.summary, 'utf8'),
        /not generated, because this repository is not private/,
      );
      assert.match(res.stdout, /::warning::/);
      assert.equal(codes(s.db).length, 0);
      assert.ok(!existsSync(join(s.files.codeDir, 'admin-setup-code.txt')));
      assert.doesNotMatch(
        res.stdout + readFileSync(s.files.summary, 'utf8'),
        /\b[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}\b/,
      );
    });
  }

  test('admin-recovery-code in a public repo: fails, no code stored, no artifact', () => {
    const s = setup();
    addAdmin(s.db);
    const res = s.run('admin-recovery-code', {
      GITHUB_ACTIONS: 'true',
      REPO_VISIBILITY: 'public',
      REPO_VISIBILITY_LIVE: 'public',
    });
    assert.equal(res.status, 1);
    assert.match(res.stdout, /::error::Admin recovery code \(staging\): not generated/);
    assert.match(readFileSync(s.files.output, 'utf8'), /^status=public-repo$/m);
    assert.equal(codes(s.db).length, 0);
    assert.ok(!existsSync(join(s.files.codeDir, 'admin-setup-code.txt')));
  });

  test('internal visibility (and PRIVATE in any case) still makes a code', () => {
    for (const visibility of ['internal', 'PRIVATE']) {
      const s = setup();
      const res = s.run('admin-code', {
        GITHUB_ACTIONS: 'true',
        REPO_VISIBILITY: visibility,
        REPO_VISIBILITY_LIVE: visibility,
      });
      assert.equal(res.status, 0, res.stdout + res.stderr);
      assert.match(readFileSync(s.files.output, 'utf8'), /^status=created$/m);
    }
  });

  test('outside GitHub Actions (local run) the visibility is not checked', () => {
    const s = setup();
    const res = s.run('admin-code', {});
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(readFileSync(s.files.output, 'utf8'), /^status=created$/m);
  });

  test('both workflows pass the event and the live visibility to the admin-code step', () => {
    for (const name of ['_deploy.yml', 'admin-access.yml']) {
      const yml = readFileSync(join(ROOT, '.github', 'workflows', name), 'utf8');
      assert.match(
        yml,
        /REPO_VISIBILITY_LIVE: \$\{\{ steps\.repo_visibility\.outputs\.visibility \}\}\n\s+REPO_VISIBILITY: \$\{\{ github\.event\.repository\.visibility \}\}\n\s+run: node \.github\/scripts\/cf-deploy\.mjs admin-(recovery-)?code /,
        name,
      );
    }
  });

  // TASK-0060: a re-run of an old run reuses its old event payload, so REPO_VISIBILITY can still
  // say 'private' after the repository went public. The live API value must agree.
  test('live visibility public + event visibility private (re-run of an old run): no code', () => {
    const s = setup();
    const res = s.run('admin-code', {
      GITHUB_ACTIONS: 'true',
      REPO_VISIBILITY: 'private',
      REPO_VISIBILITY_LIVE: 'public',
    });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(readFileSync(s.files.output, 'utf8'), /^status=public-repo$/m);
    assert.match(readFileSync(s.files.summary, 'utf8'), /live API visibility='public'/);
    assert.equal(codes(s.db).length, 0);
    assert.ok(!existsSync(join(s.files.codeDir, 'admin-setup-code.txt')));
  });

  test('live visibility missing (API error gives empty) + event private: no code', () => {
    for (const live of ['', undefined]) {
      const s = setup();
      const extra = { GITHUB_ACTIONS: 'true', REPO_VISIBILITY: 'private' };
      if (live !== undefined) extra.REPO_VISIBILITY_LIVE = live;
      const res = s.run('admin-code', extra);
      assert.equal(res.status, 0, res.stdout + res.stderr);
      assert.match(readFileSync(s.files.output, 'utf8'), /^status=public-repo$/m);
      assert.equal(codes(s.db).length, 0);
      assert.ok(!existsSync(join(s.files.codeDir, 'admin-setup-code.txt')));
    }
  });

  test('admin-recovery-code with live public + event private: fails, no code', () => {
    const s = setup();
    addAdmin(s.db);
    const res = s.run('admin-recovery-code', {
      GITHUB_ACTIONS: 'true',
      REPO_VISIBILITY: 'private',
      REPO_VISIBILITY_LIVE: 'public',
    });
    assert.equal(res.status, 1);
    assert.match(res.stdout, /::error::Admin recovery code \(staging\): not generated/);
    assert.equal(codes(s.db).length, 0);
  });

  test('live private + event public (event wins as the stricter value): no code', () => {
    const s = setup();
    const res = s.run('admin-code', {
      GITHUB_ACTIONS: 'true',
      REPO_VISIBILITY: 'public',
      REPO_VISIBILITY_LIVE: 'private',
    });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(readFileSync(s.files.output, 'utf8'), /^status=public-repo$/m);
    assert.equal(codes(s.db).length, 0);
  });

  test('both live and event visibility private: a code is made', () => {
    const s = setup();
    const res = s.run('admin-code', {
      GITHUB_ACTIONS: 'true',
      REPO_VISIBILITY: 'private',
      REPO_VISIBILITY_LIVE: 'private',
    });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(readFileSync(s.files.output, 'utf8'), /^status=created$/m);
    assert.equal(codes(s.db).length, 1);
  });

  test('the live-visibility step uses only the job token, no ${{ }} in its script', () => {
    for (const name of ['_deploy.yml', 'admin-access.yml']) {
      const yml = readFileSync(join(ROOT, '.github', 'workflows', name), 'utf8');
      const step = yml.match(/- name: Read live repository visibility\n[\s\S]*?(?=\n\n)/);
      assert.ok(step, name);
      assert.match(step[0], /id: repo_visibility/, name);
      assert.match(step[0], /GH_TOKEN: \$\{\{ github\.token \}\}/, name);
      assert.doesNotMatch(step[0], /secrets\./, name);
      const script = step[0].slice(step[0].indexOf('run: |'));
      assert.doesNotMatch(script, /\$\{\{/, name);
      assert.match(script, /public \| private \| internal\) ;;/, name);
      // Least privilege: the token needs only metadata read, so permissions stay contents: read.
      assert.match(yml, /^permissions:\n {2}contents: read\n\n/m, name);
    }
  });
});

describe('.github/workflows/admin-access.yml (TASK-0010, static checks)', () => {
  const file = join(ROOT, '.github', 'workflows', 'admin-access.yml');
  const yml = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const lines = yml.split(/\r?\n/).filter((l) => !/^\s*#/.test(l));
  const top = (key) => lines.findIndex((l) => l === `${key}:`);
  /** The lines of a top-level block, e.g. `on`. */
  const block = (key) => {
    const start = top(key);
    if (start < 0) return [];
    const end = lines.findIndex((l, i) => i > start && /^\S/.test(l));
    return lines.slice(start + 1, end < 0 ? undefined : end).filter((l) => l.trim());
  };

  test('runs only by hand (workflow_dispatch), never on push, schedule or a call', () => {
    const on = block('on');
    const triggers = on.filter((l) => /^ {2}\S/.test(l)).map((l) => l.trim());
    assert.deepEqual(triggers, ['workflow_dispatch:']);
  });

  test('has exactly one input, environment: staging | production', () => {
    const on = block('on').join('\n');
    const inputs = [...on.matchAll(/^ {6}(\S+):$/gm)].map((m) => m[1]);
    assert.deepEqual(inputs, ['environment']);
    assert.match(on, /type: choice/);
    const options = [...on.matchAll(/^\s+- (\S+)$/gm)].map((m) => m[1]);
    assert.deepEqual(options, ['staging', 'production']);
    assert.doesNotMatch(on, /default:/);
  });

  test('permissions: contents read only', () => {
    assert.deepEqual(
      block('permissions').map((l) => l.trim()),
      ['contents: read'],
    );
    assert.doesNotMatch(yml.replace(/^permissions:\n {2}contents: read$/m, ''), /permissions:/);
  });

  test('Cloudflare secrets are step-scoped, never workflow- or job-wide', () => {
    const secretLines = lines.filter((l) => l.includes('secrets.'));
    assert.ok(secretLines.length >= 2);
    for (const l of secretLines) {
      assert.match(
        l,
        /^ {10}CLOUDFLARE_(API_TOKEN|ACCOUNT_ID): \$\{\{ secrets\.CLOUDFLARE_\1 \}\}$/,
      );
    }
  });

  test('uses the recovery command, the existing-database lookup and the 1-day artifact', () => {
    assert.match(yml, /cf-deploy\.mjs d1-existing --env "\$TARGET_ENV"/);
    assert.match(yml, /cf-deploy\.mjs admin-recovery-code --env "\$TARGET_ENV"/);
    assert.doesNotMatch(yml, /cf-deploy\.mjs d1 /);
    assert.match(
      yml,
      /name: admin-setup-code\n\s+path: .*admin-setup-code\/\n\s+retention-days: 1/,
    );
    assert.match(yml, /if: steps\.admin_code\.outputs\.status == 'created'/);
    // Nothing prints a code or the artifact file.
    assert.doesNotMatch(lines.join('\n'), /cat |echo .*code|admin-setup-code\.txt/i);
  });
});

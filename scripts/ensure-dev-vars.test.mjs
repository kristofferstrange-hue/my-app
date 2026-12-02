// Unit tests for scripts/ensure-dev-vars.mjs (TASK-0040). Run with `npm run test:scripts`.
// Each test runs the script in its own temporary folder.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./ensure-dev-vars.mjs', import.meta.url));
let dir = '';

const run = (...args) =>
  spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: 'utf8' });
const read = (...parts) => readFileSync(join(dir, ...parts), 'utf8');

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ensure-dev-vars-'));
  writeFileSync(join(dir, '.dev.vars.example'), 'PIN_PEPPER=example\n');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('ensure-dev-vars', () => {
  test('creates .dev.vars from the example and never overwrites it', () => {
    assert.equal(run().status, 0);
    assert.equal(read('.dev.vars'), 'PIN_PEPPER=example\n');
    writeFileSync(join(dir, '.dev.vars'), 'PIN_PEPPER=mine\n');
    assert.equal(run().status, 0);
    assert.equal(read('.dev.vars'), 'PIN_PEPPER=mine\n');
  });

  test('without --build it leaves dist/ alone', () => {
    mkdirSync(join(dir, 'dist', 'app_local'), { recursive: true });
    writeFileSync(join(dir, 'dist', 'app_local', 'wrangler.json'), '{}');
    assert.equal(run().status, 0);
    assert.equal(existsSync(join(dir, 'dist', 'app_local', '.dev.vars')), false);
  });

  test('--build copies .dev.vars into Worker build folders that have none', () => {
    mkdirSync(join(dir, 'dist', 'app_local'), { recursive: true });
    mkdirSync(join(dir, 'dist', 'client'), { recursive: true });
    writeFileSync(join(dir, 'dist', 'app_local', 'wrangler.json'), '{}');
    const result = run('--build');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(read('dist', 'app_local', '.dev.vars'), 'PIN_PEPPER=example\n');
    // Not a Worker folder (no wrangler.json): untouched.
    assert.equal(existsSync(join(dir, 'dist', 'client', '.dev.vars')), false);
  });

  test('--build keeps the copy the build already made', () => {
    mkdirSync(join(dir, 'dist', 'app_local'), { recursive: true });
    writeFileSync(join(dir, 'dist', 'app_local', 'wrangler.json'), '{}');
    writeFileSync(join(dir, 'dist', 'app_local', '.dev.vars'), 'PIN_PEPPER=built\n');
    assert.equal(run('--build').status, 0);
    assert.equal(read('dist', 'app_local', '.dev.vars'), 'PIN_PEPPER=built\n');
  });

  test('--build without a dist/ folder is fine', () => {
    assert.equal(run('--build').status, 0);
  });

  test('refuses unknown arguments', () => {
    const result = run('--remote');
    assert.equal(result.status, 2);
    assert.match(result.stderr, /unknown argument/);
  });
});

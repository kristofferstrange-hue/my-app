// TASK-0053: CI paths-ignore list and the production release guard.
//  - The paths-ignore lists in ci.yml / deploy-staging.yml must equal .github/scripts/ci-paths.mjs.
//  - The list only covers prose (never code, tests, config, migrations, packages, workflows).
//  - decideRelease (green-ancestor fallback) against a fake run list.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, test } from 'node:test';
import { CI_PATHS_IGNORE, globToRegExp, isIgnored } from '../.github/scripts/ci-paths.mjs';
import {
  MAX_ANCESTORS,
  decideRelease,
  gitChangedFiles,
  verdict,
} from '../.github/scripts/release-guard.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// Every `paths-ignore:` block in a workflow file, as arrays of unquoted patterns.
function pathsIgnoreBlocks(yaml) {
  const blocks = [];
  const lines = yaml.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*)paths-ignore:\s*$/.exec(lines[i]);
    if (!m) continue;
    // Must be a key of an event under `on:` (on: > push: > paths-ignore:), i.e. 4 spaces in.
    assert.equal(m[1].length, 4, `paths-ignore on line ${i + 1} is not under an on.<event> key`);
    const items = [];
    for (let j = i + 1; j < lines.length; j++) {
      const item = /^\s*-\s*(['"]?)(.+?)\1\s*$/.exec(lines[j]);
      if (!item || lines[j].search(/\S/) <= m[1].length) break;
      items.push(item[2]);
    }
    blocks.push(items);
  }
  return blocks;
}

describe('CI paths-ignore list', () => {
  test('is exactly the agreed prose-only list', () => {
    assert.deepEqual([...CI_PATHS_IGNORE], ['team/**', 'docs/**', '.claude/**', '**/*.md']);
  });

  for (const [file, triggers] of [
    ['.github/workflows/ci.yml', 2], // push + pull_request
    ['.github/workflows/deploy-staging.yml', 1], // push
  ]) {
    test(`${file} paths-ignore equals ci-paths.mjs`, () => {
      const yaml = read(file);
      const blocks = pathsIgnoreBlocks(yaml);
      assert.equal(
        blocks.length,
        triggers,
        `expected ${triggers} paths-ignore block(s) in ${file}`,
      );
      for (const block of blocks) {
        assert.deepEqual(
          block,
          [...CI_PATHS_IGNORE],
          `${file} paths-ignore drifted from ci-paths.mjs`,
        );
      }
      assert.doesNotMatch(yaml, /^\s*paths:\s*$/m, `${file} must not use a positive paths: filter`);
    });
  }

  test('ci.yml keeps workflow_dispatch so a full run can always be forced', () => {
    assert.match(read('.github/workflows/ci.yml'), /^\s{2}workflow_dispatch:/m);
  });

  // TASK-0061: e2e is sharded inside ci.yml, so each commit keeps exactly one ci.yml run and the
  // release guard's "ci.yml run conclusion" still covers the whole e2e suite.
  test('ci.yml runs e2e in 3 shards plus one E2E aggregate job in the same workflow', () => {
    const yaml = read('.github/workflows/ci.yml');
    assert.match(yaml, /^\s+fail-fast: false$/m);
    assert.match(yaml, /^\s+shard: \[1, 2, 3\]$/m);
    assert.match(yaml, /npm run test:e2e -- --shard=\$\{\{ matrix\.shard \}\}\/3/);
    assert.match(yaml, /name: playwright-report-e2e-shard-\$\{\{ matrix\.shard \}\}/);
    assert.match(yaml, /^ {2}e2e:\n {4}name: E2E\n {4}needs: e2e-shard\n {4}if: always\(\)$/m);
    for (const f of [
      'deploy-staging.yml',
      'deploy-production.yml',
      '_deploy.yml',
      'admin-access.yml',
    ]) {
      assert.doesNotMatch(
        read(`.github/workflows/${f}`),
        /test:e2e/,
        `${f} must not run the e2e suite`,
      );
    }
  });

  test('ignores prose', () => {
    for (const p of [
      'team/backlog/TASK-0053.md',
      'team/sprints/sprint-05/log.md',
      'team/assets/diagram.svg',
      'docs/runbook.md',
      'docs/adr/0002-hosting.md',
      'docs/img/screen.png',
      '.claude/agents/devops-engineer.md',
      'README.md',
      'CHANGELOG.md',
      'src/apps/world-trip/NOTES.md',
    ]) {
      assert.equal(isIgnored(p), true, p);
    }
  });

  test('never ignores code, tests, config, migrations, packages, assets or workflows', () => {
    for (const p of [
      'src/client/main.tsx',
      'src/worker/index.ts',
      'src/apps/world-trip/client/world-trip.css',
      'e2e/world-trip.spec.ts',
      'scripts/backlog.py',
      'scripts/release-guard.test.mjs',
      'migrations/0006_user_rewards_equipped.sql',
      'package.json',
      'package-lock.json',
      'wrangler.jsonc',
      'vite.config.ts',
      'tsconfig.json',
      '.prettierignore',
      '.nvmrc',
      '.github/workflows/ci.yml',
      '.github/scripts/ci-paths.mjs',
      '.github/dependabot.yml',
      'public/favicon.svg',
      'index.html',
      'teams/x.ts', // prefix look-alikes
      'docsite/a.ts',
      'src/docs/x.ts',
      'src/team/x.ts',
      'README.mdx',
      'NOTES.MD', // case-sensitive like GitHub
      'md',
      '',
    ]) {
      assert.equal(isIgnored(p), false, p || '(empty)');
    }
  });

  test('globToRegExp follows GitHub semantics for * and **', () => {
    assert.ok(globToRegExp('**/*.md').test('a/b/c.md'));
    assert.ok(globToRegExp('**/*.md').test('c.md'));
    assert.ok(!globToRegExp('*.md').test('a/c.md'));
    assert.ok(globToRegExp('team/**').test('team/a/b'));
    assert.ok(!globToRegExp('team/**').test('team'));
    assert.throws(() => globToRegExp('!docs/**'), /Unsupported/);
  });
});

// ------------------------------------------------------------------------------------------
// decideRelease with a fake run list.

const ok = { status: 'completed', conclusion: 'success', headBranch: 'main' };
const failed = { status: 'completed', conclusion: 'failure', headBranch: 'main' };
const cancelled = { status: 'completed', conclusion: 'cancelled', headBranch: 'main' };
const running = { status: 'in_progress', conclusion: null, headBranch: 'main' };

const sha = (n) => n.toString(16).padStart(40, '0');

/**
 * Fake history: commits[0] is the tagged commit, commits[i+1] its first parent.
 * Each commit: { ci: [runs], staging: [runs], files: [paths changed by this commit] }.
 */
function scenario(commits, maxAncestors) {
  const chain = commits.map((_, i) => sha(i + 1));
  const byShas = new Map(chain.map((s, i) => [s, commits[i]]));
  const calls = [];
  const runsFor = (wf, s) => {
    calls.push(`${wf}:${s}`);
    return byShas.get(s)[wf] ?? [];
  };
  const changedFiles = (base, head) => {
    assert.equal(head, chain[0]);
    const end = chain.indexOf(base);
    assert.ok(end > 0, 'base must be an ancestor of the tag');
    return [...new Set(commits.slice(0, end).flatMap((c) => c.files ?? []))];
  };
  return { chain, calls, result: decideRelease({ chain, runsFor, changedFiles, maxAncestors }) };
}

const green = (files = ['src/a.ts']) => ({ ci: [ok], staging: [ok], files });
const teamOnly = (files = ['team/sprints/sprint-05/log.md']) => ({ files });

describe('verdict', () => {
  test('green / red / pending / none', () => {
    assert.equal(verdict([]), 'none');
    assert.equal(verdict(undefined), 'none');
    assert.equal(verdict([failed, ok]), 'green'); // a successful re-run counts
    assert.equal(verdict([failed, cancelled]), 'red');
    assert.equal(verdict([failed, running]), 'pending');
    assert.equal(verdict([{ ...ok, headBranch: 'feat/x' }], { branch: 'main' }), 'none');
  });
});

describe('decideRelease', () => {
  test('tag with its own green CI and staging passes (as before)', () => {
    const { result, chain } = scenario([green(), green()]);
    assert.equal(result.ok, true);
    assert.equal(result.base, chain[0]);
    assert.equal(result.viaAncestor, false);
  });

  test('CI from a feature-branch push counts; staging must be on main', () => {
    const ciOnBranch = { ...ok, headBranch: 'release/v0.11.0' };
    let r = scenario([{ ci: [ciOnBranch], staging: [ok], files: ['src/a.ts'] }]).result;
    assert.equal(r.ok, true);
    r = scenario([
      { ci: [ok], staging: [{ ...ok, headBranch: 'feat/x' }], files: ['src/a.ts'] },
    ]).result;
    assert.equal(r.ok, false);
  });

  test('team-only tag uses the nearest green ancestor and logs it', () => {
    const { result, chain } = scenario([
      teamOnly(),
      teamOnly(['docs/runbook.md', 'README.md', '.claude/agents/x.md']),
      green(),
      green(),
    ]);
    assert.equal(result.ok, true);
    assert.equal(result.base, chain[2]);
    assert.equal(result.viaAncestor, true);
    assert.match(result.message, new RegExp(chain[2]));
  });

  test('code change between the green ancestor and the tag fails', () => {
    const { result, chain } = scenario([
      teamOnly(),
      { files: ['src/apps/world-trip/client/App.tsx'] }, // pushed with the team commit: no own run
      green(),
    ]);
    assert.equal(result.ok, false);
    assert.match(result.message, new RegExp(`commit ${chain[0].slice(0, 7)} has no green CI`, 'i'));
    assert.match(result.message, /tag the latest main commit that passed CI and staging/);
    assert.match(result.message, /src\/apps\/world-trip\/client\/App\.tsx/);
  });

  test('ancestor with red CI is skipped; the diff to the older green one decides', () => {
    // red code commit then a team commit on top: the diff back to the green one includes code.
    let r = scenario([teamOnly(), { ci: [failed], files: ['src/x.ts'] }, green()]).result;
    assert.equal(r.ok, false);
    // red team-only ancestor (e.g. a flaky forced run): code identical to the green one -> pass.
    const s = scenario([teamOnly(), { ci: [failed], files: ['team/a.md'] }, green()]);
    assert.equal(s.result.ok, true);
    assert.equal(s.result.base, s.chain[2]);
  });

  test('tag with red or cancelled CI fails without looking at ancestors', () => {
    for (const run of [failed, cancelled]) {
      const { result, calls, chain } = scenario([{ ci: [run], staging: [ok] }, green()]);
      assert.equal(result.ok, false);
      assert.match(result.message, /has no green CI/);
      assert.deepEqual(calls, [`ci:${chain[0]}`]);
    }
  });

  test('tag with CI still running fails with a wait hint', () => {
    const { result } = scenario([{ ci: [running] }, green()]);
    assert.equal(result.ok, false);
    assert.match(result.message, /still running/);
  });

  test('tag with green CI but red staging fails', () => {
    const { result } = scenario([{ ci: [ok], staging: [failed] }, green()]);
    assert.equal(result.ok, false);
    assert.match(result.message, /Deploy staging run on main failed/);
  });

  test('tag with green CI but no staging run (team-only, forced CI) falls back to the ancestor', () => {
    const { result, chain } = scenario([{ ci: [ok], files: ['team/a.md'] }, green()]);
    assert.equal(result.ok, true);
    assert.equal(result.base, chain[1]);
  });

  test('ancestor needs BOTH green CI and green staging', () => {
    const { result, chain } = scenario([
      teamOnly(),
      { ci: [ok], files: ['team/b.md'] }, // CI green, staging skipped
      { staging: [ok], files: ['team/c.md'] }, // staging but no CI (pre-TASK-0053 style)
      green(),
    ]);
    assert.equal(result.ok, true);
    assert.equal(result.base, chain[3]);
  });

  test(`no green ancestor within ${MAX_ANCESTORS} commits fails`, () => {
    const commits = [teamOnly(), ...Array.from({ length: MAX_ANCESTORS }, () => teamOnly())];
    commits.push(green()); // 51 back: out of reach
    const { result } = scenario(commits);
    assert.equal(result.ok, false);
    assert.match(result.message, new RegExp(`within ${MAX_ANCESTORS} commits`));
  });

  test(`green ancestor exactly ${MAX_ANCESTORS} back is found`, () => {
    const commits = [teamOnly(), ...Array.from({ length: MAX_ANCESTORS - 1 }, () => teamOnly())];
    commits.push(green());
    const { result, chain } = scenario(commits);
    assert.equal(result.ok, true);
    assert.equal(result.base, chain[MAX_ANCESTORS]);
  });

  test('empty chain fails', () => {
    assert.equal(decideRelease({ chain: [], runsFor: () => [], changedFiles: () => [] }).ok, false);
  });
});

describe('gitChangedFiles', () => {
  test('a rename from code into docs/ reports the old code path too', () => {
    const dir = mkdtempSync(join(tmpdir(), 'release-guard-'));
    const run = (...args) =>
      execFileSync('git', args, {
        cwd: dir,
        encoding: 'utf8',
        env: {
          ...process.env,
          GIT_AUTHOR_NAME: 't',
          GIT_AUTHOR_EMAIL: 't@example.invalid',
          GIT_COMMITTER_NAME: 't',
          GIT_COMMITTER_EMAIL: 't@example.invalid',
        },
      }).trim();
    try {
      run('init', '-q');
      const file = (p, body) => {
        mkdirSync(join(dir, dirname(p)), { recursive: true });
        writeFileSync(join(dir, p), body);
      };
      file('src/logic.ts', 'export const answer = 42;\n'.repeat(20));
      run('add', '-A');
      run('commit', '-q', '-m', 'base');
      const base = run('rev-parse', 'HEAD');
      mkdirSync(join(dir, 'docs'));
      run('mv', 'src/logic.ts', 'docs/logic.ts');
      run('commit', '-q', '-m', 'move');
      const head = run('rev-parse', 'HEAD');
      const files = gitChangedFiles(base, head, dir).sort();
      assert.deepEqual(files, ['docs/logic.ts', 'src/logic.ts']);
      assert.equal(files.every(isIgnored), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

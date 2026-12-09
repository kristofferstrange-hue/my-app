#!/usr/bin/env node
// Release guard evidence check for .github/workflows/deploy-production.yml (TASK-0053).
//
//   node .github/scripts/release-guard.mjs --tag v0.12.0 --sha <tagged commit SHA>
//
// The workflow has already checked the tag format and that the tagged commit is on main. This
// script decides whether that commit may go to production:
//
//   1. The tagged commit itself has a successful ci.yml run AND a successful "Deploy staging" run
//      on main -> pass (as before TASK-0053, plus the new green-CI requirement).
//   2. Otherwise, if the tagged commit has a failed, cancelled or still-running ci.yml or staging
//      run (and no successful one) -> fail.
//   3. Otherwise (no runs, e.g. a team/docs-only commit that paths-ignore skipped), walk the
//      first-parent ancestors (at most MAX_ANCESTORS) to the nearest one with BOTH a successful
//      ci.yml run and a successful staging run on main. Pass only if `git diff --name-only` from
//      that ancestor to the tag lists nothing but ignore-list paths (.github/scripts/ci-paths.mjs),
//      i.e. the tag ships exactly the code that passed CI and staging. Fail if a path outside the
//      list changed or no green ancestor exists within MAX_ANCESTORS.
//
// The decision is a pure function (decideRelease) so scripts/release-guard.test.mjs can test it
// with a fake run list. The CLI reads runs with `gh run list` (needs GH_TOKEN, actions: read) and
// history with git (needs a full clone: actions/checkout fetch-depth 0).
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isIgnored } from './ci-paths.mjs';

export const MAX_ANCESTORS = 50;
export const WORKFLOWS = Object.freeze({ ci: 'ci.yml', staging: 'deploy-staging.yml' });

const short = (sha) => String(sha).slice(0, 7);
const ADVICE = 'tag the latest main commit that passed CI and staging';

/**
 * Summarise the runs of one workflow for one commit.
 * @param {{status: string, conclusion: string | null, headBranch?: string}[]} runs
 * @param {{branch?: string}} [opts] only count runs on this branch (staging: main)
 * @returns {'green' | 'pending' | 'red' | 'none'}
 */
export function verdict(runs, opts = {}) {
  const relevant = (runs ?? []).filter((r) => !opts.branch || r.headBranch === opts.branch);
  if (relevant.length === 0) return 'none';
  if (relevant.some((r) => r.status === 'completed' && r.conclusion === 'success')) return 'green';
  if (relevant.some((r) => r.status !== 'completed')) return 'pending';
  return 'red';
}

function evidence(runsFor, sha) {
  const ci = verdict(runsFor('ci', sha));
  // Only query staging when it can matter (saves API calls during the ancestor walk).
  const staging = ci === 'green' ? verdict(runsFor('staging', sha), { branch: 'main' }) : 'none';
  return { ci, staging };
}

/**
 * Decide whether the tagged commit may be released.
 * @param {object} p
 * @param {string[]} p.chain first-parent history starting at the tagged commit: [tag, parent, ...]
 * @param {(workflow: 'ci' | 'staging', sha: string) => object[]} p.runsFor runs of that workflow for that commit
 * @param {(base: string, head: string) => string[]} p.changedFiles paths changed between two commits
 * @param {number} [p.maxAncestors]
 * @returns {{ok: true, base: string, viaAncestor: boolean, message: string} | {ok: false, message: string}}
 */
export function decideRelease({ chain, runsFor, changedFiles, maxAncestors = MAX_ANCESTORS }) {
  if (!Array.isArray(chain) || chain.length === 0) {
    return { ok: false, message: 'No tagged commit given.' };
  }
  const tag = chain[0];
  const own = evidence(runsFor, tag);

  if (own.ci === 'green' && own.staging === 'green') {
    return {
      ok: true,
      base: tag,
      viaAncestor: false,
      message: `Commit ${short(tag)} has a successful CI run and a successful Deploy staging run on main.`,
    };
  }
  if (own.ci === 'red') {
    return {
      ok: false,
      message: `Commit ${short(tag)} has no green CI (its ci.yml run failed or was cancelled); ${ADVICE}.`,
    };
  }
  if (own.ci === 'pending') {
    return {
      ok: false,
      message: `Commit ${short(tag)} has no green CI yet (ci.yml is still running); wait for it to pass and re-run this workflow, or ${ADVICE}.`,
    };
  }
  if (own.staging === 'red' || own.staging === 'pending') {
    const state = own.staging === 'red' ? 'failed or was cancelled' : 'is still running';
    return {
      ok: false,
      message: `Commit ${short(tag)} has green CI but its Deploy staging run on main ${state}; ${ADVICE}.`,
    };
  }

  // No (complete) evidence for the tagged commit itself: look for the nearest green ancestor.
  const limit = Math.min(chain.length - 1, maxAncestors);
  for (let i = 1; i <= limit; i++) {
    const sha = chain[i];
    const ev = evidence(runsFor, sha);
    if (ev.ci !== 'green' || ev.staging !== 'green') continue;

    const outside = changedFiles(sha, tag).filter((f) => !isIgnored(f));
    if (outside.length > 0) {
      const list = outside.slice(0, 10).join(', ') + (outside.length > 10 ? ', ...' : '');
      return {
        ok: false,
        message:
          `Commit ${short(tag)} has no green CI; ${ADVICE}. ` +
          `Nearest green ancestor is ${short(sha)}, but files outside the CI ignore list changed since: ${list}.`,
      };
    }
    return {
      ok: true,
      base: sha,
      viaAncestor: true,
      message:
        `Commit ${short(tag)} has no CI/staging run of its own; using green ancestor ${sha} ` +
        `(${i} commit(s) back): only ignore-list paths changed since, so the released code is the code that passed CI and staging.`,
    };
  }
  return {
    ok: false,
    message: `Commit ${short(tag)} has no green CI; ${ADVICE}. No first-parent ancestor within ${maxAncestors} commits has both a successful CI run and a successful Deploy staging run on main.`,
  };
}

// ---------------------------------------------------------------------------------------------
// CLI (thin): git + gh adapters around decideRelease.

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

export function firstParentChain(sha, maxAncestors = MAX_ANCESTORS) {
  return git(['rev-list', '--first-parent', `--max-count=${maxAncestors + 1}`, sha])
    .split('\n')
    .filter(Boolean);
}

export function gitChangedFiles(base, head, cwd) {
  // --no-renames: a rename reports BOTH the old and the new path, so moving code into docs/ is
  // never mistaken for a docs-only change.
  return git(['diff', '--name-only', '--no-renames', '-z', base, head], cwd)
    .split('\0')
    .filter(Boolean);
}

function ghRuns(repo, workflow, sha) {
  const out = execFileSync(
    'gh',
    [
      'run',
      'list',
      '--repo',
      repo,
      '--workflow',
      WORKFLOWS[workflow],
      '--commit',
      sha,
      '--limit',
      '50',
      '--json',
      'status,conclusion,headBranch,event,databaseId',
    ],
    { encoding: 'utf8' },
  );
  return JSON.parse(out || '[]');
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const [key, inline] = argv[i].split('=', 2);
    if (key !== '--tag' && key !== '--sha') throw new Error(`Unknown argument '${argv[i]}'`);
    args[key.slice(2)] = inline ?? argv[++i];
  }
  if (!args.sha || !/^[0-9a-f]{40}$/.test(args.sha))
    throw new Error('--sha <40-hex commit SHA> is required');
  return args;
}

function main() {
  const { tag = '(tag)', sha } = parseArgs(process.argv.slice(2));
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo) throw new Error('GITHUB_REPOSITORY is not set');

  const chain = firstParentChain(sha);
  const result = decideRelease({
    chain,
    runsFor: (workflow, commit) => ghRuns(repo, workflow, commit),
    changedFiles: (base, head) => gitChangedFiles(base, head),
  });

  if (!result.ok) {
    console.log(`::error::${tag}: ${result.message}`);
    process.exitCode = 1;
    return;
  }
  console.log(`${tag}: ${result.message}`);
  console.log(`Evidence commit (CI + staging): ${result.base}`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `base=${result.base}\n`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `Release guard: ${tag} (${short(sha)}) passed. CI + staging evidence from \`${short(result.base)}\`` +
        `${result.viaAncestor ? ' (green ancestor; only ignore-list paths changed since)' : ''}.\n`,
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (err) {
    console.log(`::error::Release guard could not run: ${err.message}`);
    process.exitCode = 1;
  }
}

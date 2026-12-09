// TASK-0053: the one list of paths whose changes never need CI or a staging deploy.
//
// Used by .github/scripts/release-guard.mjs. The `paths-ignore` lists in .github/workflows/ci.yml
// and .github/workflows/deploy-staging.yml must equal it exactly; scripts/release-guard.test.mjs
// fails if they drift.
//
// Only prose may go here. Never add code, tests, config, migrations, package files, assets or
// workflows (nothing in src/, e2e/, scripts/, migrations/, .github/, package*.json, *.ts, *.json,
// *.svg ...). Nothing in the build or the tests reads these paths (see TASK-0053 findings).

/** GitHub Actions glob patterns, in the same order as in the workflow files. */
export const CI_PATHS_IGNORE = Object.freeze(['team/**', 'docs/**', '.claude/**', '**/*.md']);

// Convert the subset of GitHub's filter-pattern syntax used above to a RegExp:
// `**` matches any characters including `/`, `*` matches any characters except `/`, and a
// `**` followed by `/` also matches zero directories (so the .md pattern matches `README.md`).
// Matching is case-sensitive, like GitHub's. Other glob syntax is rejected, not guessed.
export function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i];
    if (ch === '*' && glob[i + 1] === '*') {
      if (glob[i + 2] === '/') {
        re += '(?:.*/)?';
        i += 2;
      } else {
        re += '.*';
        i += 1;
      }
    } else if (ch === '*') {
      re += '[^/]*';
    } else if (ch === '?' || ch === '[' || ch === '!' || ch === '+') {
      throw new Error(`Unsupported glob character '${ch}' in '${glob}'`);
    } else {
      re += ch.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    }
  }
  return new RegExp(`^${re}$`);
}

const MATCHERS = CI_PATHS_IGNORE.map(globToRegExp);

/** True if a change to this repo-relative path (forward slashes) never needs CI. */
export function isIgnored(path) {
  if (typeof path !== 'string' || path === '') return false;
  return MATCHERS.some((re) => re.test(path));
}

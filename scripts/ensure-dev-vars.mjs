// Creates .dev.vars from .dev.vars.example on first `npm run dev`, so a fresh clone runs
// without manual steps. Never overwrites an existing .dev.vars.
//
// `--build` (used by the Playwright webServer before `vite preview`, TASK-0040): also copies
// .dev.vars into every Worker folder of an existing `dist/` build that has none. The Cloudflare
// Vite plugin copies .dev.vars into the build output at build time and `vite preview` reads it
// from there, so a build made before .dev.vars existed (a fresh worktree) would otherwise serve
// a Worker without PIN_PEPPER. A copy that the build already made is never replaced.
import { copyFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const unknown = args.filter((a) => a !== '--build');
if (unknown.length > 0) {
  console.error(`ensure-dev-vars: unknown argument(s): ${unknown.join(' ')} (only --build)`);
  process.exit(2);
}

if (!existsSync('.dev.vars') && existsSync('.dev.vars.example')) {
  copyFileSync('.dev.vars.example', '.dev.vars');
  console.log('Created .dev.vars from .dev.vars.example (local-only values).');
}

if (args.includes('--build') && existsSync('.dev.vars') && existsSync('dist')) {
  for (const entry of readdirSync('dist', { withFileTypes: true })) {
    const dir = join('dist', entry.name);
    if (!entry.isDirectory() || !existsSync(join(dir, 'wrangler.json'))) continue;
    if (existsSync(join(dir, '.dev.vars'))) continue;
    copyFileSync('.dev.vars', join(dir, '.dev.vars'));
    console.log(`Copied .dev.vars into ${dir} (the build ran before .dev.vars existed).`);
  }
}

// Creates .dev.vars from .dev.vars.example on first `npm run dev`, so a fresh clone runs
// without manual steps. Never overwrites an existing .dev.vars.
import { copyFileSync, existsSync } from 'node:fs';

if (!existsSync('.dev.vars') && existsSync('.dev.vars.example')) {
  copyFileSync('.dev.vars.example', '.dev.vars');
  console.log('Created .dev.vars from .dev.vars.example (local-only values).');
}

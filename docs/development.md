# Development

Owner: `devops-engineer`. Edited for clarity by `tech-writer`. Stack: [ADR-0001](adr/0001-stack.md).
Hosting and CI/CD: [ADR-0002](adr/0002-hosting.md).

## Prerequisites

- **Node 22 LTS**, pinned in `.nvmrc` (`nvm use` / `fnm use`). Any Node >= 22.12 works.
- npm (comes with Node) and Git.
- Python 3 only for the team backlog CLI (`py -3 scripts/backlog.py` on Windows, `python3` elsewhere).
- No Docker and no Cloudflare account. Local dev runs the real Workers runtime (workerd) and a
  local D1 (SQLite) through Miniflare.

## First-time setup

```bash
git clone <repo-url> && cd <repo>
npm install
npm run dev          # http://localhost:5173
```

The first `npm run dev` does the rest for you:

1. Creates `.dev.vars` from `.dev.vars.example` if it is missing (local-only values).
2. Generates Worker types (`worker-configuration.d.ts`, gitignored).
3. Applies the local D1 migrations.

For e2e tests, install the browser once: `npm run e2e:install` (or `npx playwright install chromium`).

Behind a corporate proxy with TLS inspection, see [Troubleshooting](#troubleshooting) first.

## Run the app locally

```bash
npm run dev          # Vite + the Worker in workerd, with HMR, on http://localhost:5173
```

- The React SPA and the Hono API (`/api/*`) are served from the same origin, as in production.
- The local D1 database lives in `.wrangler/state` (gitignored).
- Port 5173 in use: `npm run dev -- --port 5174`.
- To try the production build locally: `npm run build && npm run preview` (port 4173).

## npm scripts

| Script | What it does |
|---|---|
| `dev` | Creates `.dev.vars` if missing, generates types, applies local D1 migrations, starts Vite + Worker (workerd) with HMR on port 5173 |
| `build` | Generates Worker types, typechecks (`tsc -b`), builds SPA + Worker into `dist/`. `CLOUDFLARE_ENV=staging\|production` selects the deploy environment. |
| `preview` | Serves the production build locally in workerd on port 4173 (run `build` first) |
| `lint` | ESLint + Prettier check. `npm run format` fixes formatting. |
| `typecheck` | `wrangler types` + `tsc -b` over the app, worker and config projects |
| `test` | Vitest, all projects (see [Tests](#tests)). `npm run test:watch` for watch mode. |
| `test:e2e` | Playwright specs in `e2e/` on projects `desktop-chromium`, `mobile-chromium` (Pixel 7) and `tablet-chromium` (820x1180, touch). Starts the app itself unless `BASE_URL` is set. |
| `test:smoke` | Playwright `smoke` project: specs in `e2e/smoke/` tagged `@smoke`, against `BASE_URL` (or the local app) |
| `e2e:install` | Installs Playwright Chromium (+ OS dependencies) |
| `db:migrate:local` | Applies `migrations/*.sql` to the local D1 |
| `db:migrate:staging` / `db:migrate:production` | Remote migrations. CI does this; needs Cloudflare credentials. |
| `cf-typegen` | Regenerates `worker-configuration.d.ts` (gitignored) from `wrangler.jsonc` |
| `admin:code` | Not built yet: prints a one-time admin setup code for local D1 (TASK-0013, ADR-0003). See the [runbook](runbook.md#create-the-first-admin). |

## Environment variables and secrets

Names only, never values. `.env`, `.env.*`, `.dev.vars` and `.dev.vars.*` are gitignored, except
the `*.example` files.

**Worker (runtime) variables** live in `.dev.vars` locally (see `.dev.vars.example`) and as Worker
secrets remotely (see the [runbook](runbook.md#secrets)):

| Name | Purpose |
|---|---|
| `PIN_PEPPER` | Server-side pepper for PIN hashing (ADR-0001). Any random string locally. Changing it invalidates every stored PIN. |
| `ENVIRONMENT` | Not a secret. Set per environment in `wrangler.jsonc` (`local`, `staging`, `production`). |

**Tooling variables** (shell or CI). None are needed for the quick start. There is no
`.env.example` yet (TASK-0011); this table is the reference.

| Name | Used by | Default |
|---|---|---|
| `BASE_URL` | Playwright target URL | Unset: Playwright starts the local app |
| `E2E_PORT` | Port of the app Playwright starts | 5173 locally, 4173 in CI |
| `E2E_ENV`, `EXPECTED_VERSION`, `E2E_*_USERNAME` / `E2E_*_PIN` | Playwright harness | See [testing.md](testing.md#4-how-to-run) |
| `CI` | Playwright: use `vite preview` of the build, retries, forbid `.only` | Unset |
| `APP_VERSION` | Version baked into the build | `GITHUB_SHA` or `dev` |
| `CLOUDFLARE_ENV` | Build target environment (`staging` / `production`) | Unset: local |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | wrangler remote commands | Only in CI secrets |
| `NODE_OPTIONS=--use-system-ca` | Trust the OS certificate store (corporate TLS inspection) | Unset |

## Database (local D1)

- **Create and migrate:** `npm run dev` applies migrations automatically. To run them alone:
  `npm run db:migrate:local`.
- **New migration:** `npx wrangler d1 migrations create DB <name> --config wrangler.jsonc` creates
  `migrations/NNNN_<name>.sql`. Migrations must stay additive (see the [runbook](runbook.md#d1-migrations)).
- **Query:** `npx wrangler d1 execute DB --local --config wrangler.jsonc --command "SELECT 1"`.
- **Reset:** stop the dev server, delete `.wrangler/state`, then `npm run dev`.
- **Seed:** `npm run db:migrate:local && npm run db:seed:local` creates (or resets) two local test
  accounts: admin `admin` / PIN `123456` and learner `learner` / PIN `1234` (language `en`). The
  PINs are hashed with `PIN_PEPPER` from `.dev.vars`; if you change the pepper, run the seed again.
  The command only ever writes to the **local** D1 and refuses any argument such as `--remote`.
  Accounts on staging/production come from a one-time setup code (ADR-0003).
- **Schema:** `migrations/0002_core_schema.sql`. Repositories: `src/worker/db/` (plain SQL, every
  function takes the `DB` binding first and an injectable `now` last).

## Tests

Test levels, conventions and how to run each suite: [testing.md](testing.md). Where test files go:

| Files | Runner / project | Runtime |
|---|---|---|
| `src/worker/**/*.test.ts` | Vitest `worker` | workerd via `@cloudflare/vitest-plugin`; real local D1 with `migrations/` applied (setup: `src/worker/test/apply-migrations.ts`). Use `import { env, exports } from 'cloudflare:workers'`. |
| `src/**/*.test.tsx` | Vitest `dom` | jsdom (React components) |
| other `src/**/*.test.ts` | Vitest `unit` | Node (pure logic) |
| `e2e/**/*.spec.ts` | Playwright `desktop-chromium`, `mobile-chromium`, `tablet-chromium` | Chromium, local app or `BASE_URL` |
| `e2e/smoke/**/*.spec.ts` | Playwright `smoke` (tests tagged `@smoke`) | Any `BASE_URL`; read-only, no seeded data |

Run one Vitest project: `npx vitest run --project worker`. Smoke against staging:
`BASE_URL=https://skillquest-staging.<account-subdomain>.workers.dev npm run test:smoke`.

## Config files

| File | Purpose |
|---|---|
| `wrangler.jsonc` | Worker, assets, D1 bindings. Top level = local, plus `env.staging` and `env.production`. |
| `vite.config.ts` | React + Cloudflare Vite plugins, `__APP_VERSION__` |
| `vitest.config.ts` | Vitest projects `unit`, `dom`, `worker` |
| `playwright.config.ts` | `testDir: 'e2e'`, `BASE_URL`, projects `desktop-chromium`, `mobile-chromium`, `tablet-chromium`, `smoke` |
| `tsconfig.{app,worker,node}.json` | Client (DOM), Worker (workers runtime types), Node tooling and `e2e/` |
| `eslint.config.js`, `.prettierrc.json` | Lint and format |
| `migrations/` | D1 SQL migrations `NNNN_name.sql` |

## Troubleshooting

- **`SELF_SIGNED_CERT_IN_CHAIN` during `npm install` or the Playwright download** (corporate TLS
  inspection): make Node trust the OS certificate store, for example
  `NODE_OPTIONS=--use-system-ca npm install` (Node >= 22.15). Do not disable TLS verification.
- **npm 11 warns about install scripts:** `esbuild` and `workerd` need their postinstall (native
  binaries). They are approved in `package.json` under `allowScripts`.
- **Port 5173 in use:** `npm run dev -- --port 5174`.
- **Reset local data:** stop the dev server, delete `.wrangler/state`, then `npm run dev`.
- **Types for `env.DB` missing in the editor:** `npm run cf-typegen`.
- **Windows: `backlog.py` crashes when printing its change summary:** set
  `PYTHONIOENCODING=utf-8` (BUG-0001).

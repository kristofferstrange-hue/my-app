# Development guide

Owner: devops-engineer. Stack: [ADR-0001](adr/0001-stack.md). Hosting/CI: [ADR-0002](adr/0002-hosting.md).

## Prerequisites

- **Node 22 LTS** (pinned in `.nvmrc`; `nvm use` / `fnm use`). Any Node >= 22.12 works.
- Git. Python 3 only for the team backlog CLI (`py -3 scripts/backlog.py` on Windows).
- No Docker, no Cloudflare account: local dev runs the real Workers runtime (workerd) and a
  local D1 (SQLite) through Miniflare.

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # unit + Workers integration tests
```

On first `npm run dev`, `.dev.vars` is created from `.dev.vars.example` (local-only values),
Worker types are generated, and local D1 migrations are applied.

For e2e tests, install the browser once: `npm run e2e:install` (or `npx playwright install chromium`).

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Creates `.dev.vars` if missing, generates types, applies local D1 migrations, starts Vite + Worker (workerd) with HMR on port 5173 |
| `npm run build` | Generates Worker types, typechecks (`tsc -b`), builds SPA + Worker into `dist/`. `CLOUDFLARE_ENV=staging\|production` selects the deploy environment. |
| `npm run preview` | Serves the production build locally in workerd on port 4173 (run `build` first) |
| `npm run lint` | ESLint + Prettier check (`npm run format` fixes formatting) |
| `npm run typecheck` | `wrangler types` + `tsc -b` over app, worker and config projects |
| `npm test` | Vitest, all projects (see below). `npm run test:watch` for watch mode. |
| `npm run test:e2e` | Playwright specs in `e2e/` on desktop Chromium + mobile (Pixel 7). Starts the app itself unless `BASE_URL` is set. |
| `npm run test:smoke` | Playwright specs in `e2e/smoke/` only, against `BASE_URL` (or the local app) |
| `npm run e2e:install` | Installs Playwright Chromium (+ OS deps) |
| `npm run db:migrate:local` | Applies `migrations/*.sql` to the local D1 |
| `npm run db:migrate:staging` / `db:migrate:production` | Remote migrations (CI does this; needs Cloudflare credentials) |
| `npm run cf-typegen` | Regenerates `worker-configuration.d.ts` (gitignored) from `wrangler.jsonc` |

## Tests: where they go

| Files | Vitest project | Runtime |
|---|---|---|
| `src/worker/**/*.test.ts` | `worker` | workerd via `@cloudflare/vitest-plugin`; real local D1 with `migrations/` applied (setup: `src/worker/test/apply-migrations.ts`). Use `import { env, exports } from 'cloudflare:workers'`. |
| `src/**/*.test.tsx` | `dom` | jsdom (React components) |
| other `src/**/*.test.ts` | `unit` | Node (pure logic) |
| `e2e/**/*.spec.ts` | Playwright | Chromium desktop + mobile |
| `e2e/smoke/**/*.spec.ts` | Playwright `smoke` project | Any `BASE_URL`; read-only, no seeded data |

Run one project: `npx vitest run --project worker`. Run against staging:
`BASE_URL=https://my-app-staging.<account-subdomain>.workers.dev npm run test:smoke`.

## Environment variables

**Worker (runtime) variables** live in `.dev.vars` locally (gitignored, see `.dev.vars.example`)
and as Worker secrets remotely (`docs/runbook.md`):

| Name | Purpose |
|---|---|
| `PIN_PEPPER` | Server-side pepper for PIN hashing (ADR-0001). Any random string locally. |
| `ENVIRONMENT` | Not a secret: set per env in `wrangler.jsonc` (`local`, `staging`, `production`). |

**Tooling variables** (shell or CI; none needed for the quick start):

| Name | Used by | Default |
|---|---|---|
| `BASE_URL` | Playwright target URL | unset = start the local app |
| `E2E_PORT` | Port of the app Playwright starts | 5173 locally, 4173 in CI |
| `CI` | Playwright: use `vite preview` of the build, retries, forbid `.only` | unset |
| `APP_VERSION` | Version baked into the build | `GITHUB_SHA` or `dev` |
| `CLOUDFLARE_ENV` | Build target environment (`staging` / `production`) | unset = local |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | wrangler remote commands | only in CI secrets |

Never commit real values. `.env`, `.env.*`, `.dev.vars` and `.dev.vars.*` are gitignored
(except the `*.example` files).

## Layout of config files

| File | Purpose |
|---|---|
| `wrangler.jsonc` | Worker, assets, D1 bindings; top level = local, `env.staging`, `env.production` |
| `vite.config.ts` | React + Cloudflare Vite plugins, `__APP_VERSION__` |
| `vitest.config.ts` | Vitest projects `unit`, `dom`, `worker` |
| `playwright.config.ts` | `testDir: 'e2e'`, `BASE_URL`, projects `desktop-chromium`, `mobile-chromium`, `smoke` |
| `tsconfig.{app,worker,node}.json` | Client (DOM), Worker (workers runtime types), Node tooling |
| `eslint.config.js`, `.prettierrc.json` | Lint and format |
| `migrations/` | D1 SQL migrations `NNNN_name.sql`; create with `npx wrangler d1 migrations create DB <name> --config wrangler.jsonc` |

## Troubleshooting

- **`SELF_SIGNED_CERT_IN_CHAIN` during `npm install` / Playwright download** (corporate TLS
  inspection): make Node trust the OS certificate store, e.g.
  `NODE_OPTIONS=--use-system-ca npm install` (Node >= 22.15). Do not disable TLS verification.
- **npm 11 warns about install scripts:** `esbuild` and `workerd` need their postinstall
  (native binaries); they are approved in `package.json` → `allowScripts`.
- **Port 5173 in use:** `npm run dev -- --port 5174`.
- **Reset local data:** stop the dev server and delete `.wrangler/state`, then `npm run dev`.
- **Types for `env.DB` missing in the editor:** `npm run cf-typegen`.

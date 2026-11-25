# ADR-0002: Hosting, environments and CI/CD

- **Status:** accepted
- **Date:** 2026-11-25
- **Decider:** devops-engineer (TASK-0001), within the stack set by [ADR-0001](0001-stack.md)

## Context

ADR-0001 fixes the stack: one Cloudflare Worker per environment that serves the Vite/React SPA as
static assets and a Hono API under `/api/*`, backed by D1. The product constraints (team/PRODUCT.md)
are **Cloudflare free tier only**, a free `*.workers.dev` URL, no custom domain, and the release
policy "auto-release when QA says GO and there are no open S1/S2 bugs, but the **first**
production release needs the human's explicit go".

We still have to decide: names and URLs per environment, where secrets live, how CI deploys,
how migrations run, how production is gated, and which free-tier limits we depend on.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **A. Cloudflare Workers (static assets) via `wrangler` from GitHub Actions** | Matches ADR-0001. Free plan, no cold starts, one URL per env. `wrangler` is already a dev dependency. Deploys are reproducible from CI with a scoped API token. | Needs an API token as a GitHub secret. Vite plugin selects the env at build time, not via `wrangler deploy --env` (a small quirk to document). |
| B. Cloudflare Workers Builds (Git integration in the dashboard) | No token in GitHub. | Build config lives in the dashboard, not the repo. Harder to run smoke tests and D1 migrations as gated steps. Less visible to the agent team. |
| C. Cloudflare Pages | Familiar. | Cloudflare steers new projects to Workers; ADR-0001 rejected it. |
| D. Render / Fly | — | Violates "Cloudflare free tier only". |

## Decision

**Option A.** GitHub Actions builds and deploys with `wrangler`. Config is `wrangler.jsonc`
(top level = local only, `env.staging`, `env.production`).

### Environments

| Env | Worker | D1 database | URL | Deployed by |
|---|---|---|---|---|
| local | `skillquest-local` (never deployed) | `skillquest-local-db` (Miniflare, `.wrangler/state`) | `http://localhost:5173` (dev), `:4173` (preview) | `npm run dev` |
| staging | `skillquest-staging` | `skillquest-staging-db` | `https://skillquest-staging.<account-subdomain>.workers.dev` | `deploy-staging.yml` on every push to `main` |
| production | `skillquest` | `skillquest-db` | `https://skillquest.<account-subdomain>.workers.dev` | `deploy-production.yml` on tag `vX.Y.Z` or manual dispatch, after the gates below |

- `skillquest` is the product name (stakeholder decision 2026-11-25; the GitHub repo stays `my-app`).
  Renaming means changing the `name` / `database_name` values in `wrangler.jsonc` (and the URLs
  above). After the first deploy a rename creates a new Worker and URL.
- `<account-subdomain>` is the account's workers.dev subdomain, chosen once in the Cloudflare
  dashboard (Workers & Pages). It is not secret.
- `preview_urls` is off (no per-version public URLs). `workers_dev` is on (that is our public URL).
- D1 database IDs are committed in `wrangler.jsonc` (they are identifiers, not credentials). Until
  they are filled in, the placeholders `REPLACE_WITH_STAGING_D1_ID` / `REPLACE_WITH_PRODUCTION_D1_ID`
  make the deploy workflow fail fast with a clear message.
- The account ID is never in the repo; wrangler reads `CLOUDFLARE_ACCOUNT_ID` from the environment.
- Create the databases close to the users: `--location weur` (Western Europe).

### Build and deploy mechanics

- `@cloudflare/vite-plugin` picks the wrangler environment **at build time**:
  `CLOUDFLARE_ENV=staging npm run build` writes `dist/` plus a redirected config
  (`.wrangler/deploy/config.json`), then plain `npx wrangler deploy` deploys it. We do not use
  `wrangler deploy --env`.
- D1 commands bypass the redirect with an explicit config:
  `npx wrangler d1 migrations apply DB --remote --env <env> --config wrangler.jsonc`.
- The version string is the short commit SHA, injected as `__APP_VERSION__` at build
  (`config/app-version.ts`); locally it is `dev`. `/api/health` reports it (TASK-0002).

### Pipelines (`.github/workflows/`)

| Workflow | Trigger | Steps |
|---|---|---|
| `ci.yml` | push to any branch, PR to `main`, manual | lint (ESLint + Prettier) → typecheck → Vitest (unit, jsdom, Workers pool) → build → `npm audit --audit-level=high`; separate job: build → Playwright e2e (desktop + mobile Chromium) against `vite preview` of the build |
| `deploy-staging.yml` | push to `main`, manual | → `_deploy.yml` with `staging` |
| `deploy-production.yml` | tag `v*.*.*`, manual (input: tag) | release guard → `_deploy.yml` with `production` |
| `_deploy.yml` (reusable) | called only | preflight (secrets set, no D1 placeholder) → lint + unit gate → build for env → **D1 migrations** → `wrangler deploy` → wait until reachable → Playwright smoke (`e2e/smoke/`) with `BASE_URL` = deployed URL |

Migrations run **before** the new code is deployed, so they must be additive / backward compatible
with the previous release (ADR-0001, architecture §7). Deploy jobs use `concurrency` without
cancellation so a migration is never interrupted.

### Production gates (no deploy without an explicit trigger)

1. **Explicit trigger only:** a merge to `main` never deploys production. Only pushing a tag
   `vX.Y.Z` or running the workflow by hand does.
2. **Kill switch for the first release:** the guard job fails unless the repository variable
   `PRODUCTION_DEPLOY_ENABLED` is `true`. The human sets it when giving the "go" for the first
   release. After that, release policy option B applies: the Scrum Master/devops tag a release when
   QA says GO and there are no open S1/S2 bugs.
3. **Only code from `main`:** the tag must exist and point to a commit on `main` (which was already
   deployed to staging and smoke-tested).
4. **GitHub environment `production`:** holds production-scoped secrets and should be limited to
   `main` + tags `v*`. A required reviewer can be added (available on public repos and paid plans).

### Secrets and variables

| Name | Kind | Where | Used by |
|---|---|---|---|
| `CLOUDFLARE_API_TOKEN` | secret | GitHub (repo, or per environment `staging`/`production`) | deploy jobs only (migrations, deploy) |
| `CLOUDFLARE_ACCOUNT_ID` | secret | GitHub (same) | deploy jobs only |
| `PIN_PEPPER` | Worker secret | Cloudflare, per Worker, via `wrangler secret put` | the Worker at runtime |
| `PRODUCTION_DEPLOY_ENABLED` | variable | GitHub repo variables | production guard |
| `STAGING_URL`, `PRODUCTION_URL` | variable (optional) | GitHub repo variables | fallback if the URL cannot be read from wrangler's output |

- **`PIN_PEPPER` is set by a human with wrangler, not by CI.** It never passes through GitHub, is
  different per environment, and is not overwritten by deploys. Locally it is in `.dev.vars`
  (gitignored; created from `.dev.vars.example` on first `npm run dev`).
  **Rotating `PIN_PEPPER` invalidates every PIN and pending account request in that environment.**
- **API token, least privilege:** a custom token scoped to the one account with
  *Account → Workers Scripts: Edit*, *Account → D1: Edit*, *Account → Account Settings: Read*.
  No zone/DNS, KV, R2 or user permissions. Give it an expiry (e.g. 1 year) and rotate.
- CI (`ci.yml`) has no access to Cloudflare secrets. All workflows default to
  `permissions: contents: read`, check out with `persist-credentials: false`, and pass secrets only
  as step environment variables to `wrangler` (GitHub masks them in logs). No step echoes them.
- Third-party actions are pinned to commit SHAs; Dependabot updates them weekly with npm deps.

### Free-tier limits we rely on (Workers Free plan, checked 2026-11-25)

| Resource | Free limit | Our expected use |
|---|---|---|
| Worker requests | 100,000 / day (reset 00:00 UTC) | One family: hundreds/day. Static assets do not count. |
| CPU time | 10 ms per request | PBKDF2 iteration count is tuned to fit (ADR-0001). Heavy work stays in the browser. |
| Subrequests | 50 per request | A few D1 queries per request. |
| Workers per account | 100 | 2 (`skillquest-staging`, `skillquest`). |
| Cron triggers | 5 per account | 0 now; 1–2 later (purge, TASK-0009). |
| Static assets | 20,000 files per version, 25 MiB per file, free and unlimited requests | A few dozen files. |
| D1 databases | 10 per account, 500 MB each, 5 GB total | 2 databases, a few MB. |
| D1 rows | 5M read / 100k written per day | Far below (architecture §3 write budget). |
| D1 Time Travel | 7 days point-in-time restore | Our only database backup/rollback mechanism. |
| GitHub Actions | Free and unlimited on public repos; 2,000 min/month on private repos | CI ~5 min per push, deploy ~4 min. |

If a limit is hit, Workers on the free plan return errors (no surprise bill). Usage is visible in the
Cloudflare dashboard (Workers & Pages → the Worker → Metrics; D1 → Metrics).

## Consequences

- One command per environment deploys everything; staging always reflects `main`.
- The human must do a one-time setup (token, secrets, D1 databases, pepper); see
  `docs/runbook.md#first-time-setup`. Until then `deploy-staging.yml` fails at the preflight step
  with an explanatory error, while `ci.yml` stays green.
- Rollback of code is `wrangler rollback`; rollback of data is D1 Time Travel (7 days). Because
  migrations run first, a code rollback must stay compatible with the newer schema, so migrations
  stay additive.
- No external uptime service is used yet; an hourly GitHub Actions health check is proposed
  separately (TASK-0012).
- Smoke specs in `e2e/smoke/` must only read (no seeded data), so they can run against production.

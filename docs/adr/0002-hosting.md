# ADR-0002: Hosting, environments and CI/CD

- **Status:** accepted
- **Date:** 2026-11-25
- **Decider:** devops-engineer (TASK-0001), within the stack set by [ADR-0001](0001-stack.md)
- **Amended:** 2026-11-25, automatic provisioning of D1 and `PIN_PEPPER`, production gating
  without GitHub settings (TASK-0001 follow-up)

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
- The account ID is never in the repo; wrangler reads `CLOUDFLARE_ACCOUNT_ID` from the environment.

### Automatic provisioning (amended 2026-11-25, TASK-0001 follow-up)

The stakeholder is non-technical. Their whole setup is three clicks-and-paste steps: open
Workers & Pages once (creates the workers.dev subdomain), create the scoped API token, and add the
two GitHub repo secrets. They never run wrangler, create databases, set `PIN_PEPPER`, create GitHub
environments or set repo variables. So the deploy pipeline provisions everything else itself,
idempotently, with `.github/scripts/cf-deploy.mjs` (called from `_deploy.yml`):

| What | How | Idempotency / safety |
|---|---|---|
| Preflight | Checks that both secrets are set, the token is active (`/user/tokens/verify`, or the account-token variant), and the account has a workers.dev subdomain. Read-only. | Fails before anything is created, with a message that points to the runbook. |
| **D1 database** | Lists D1 databases by the env's `database_name` (`skillquest-staging-db` / `skillquest-db`). Creates it with location hint `weur` only if none exists. Writes the resolved id into the CI runner's copy of `wrangler.jsonc` (in place of the `SET_BY_DEPLOY_PIPELINE_*` placeholder) **before** the build, so the build, migrations and deploy all use it. | Lookup is by name; a second run reuses the database. No code path deletes or recreates a database. Two databases with the same name, or a committed id that does not match the named database, fail the run. The id is never committed by CI (it is not secret, so committing it by hand later is allowed and gets checked). |
| Migrations | `wrangler d1 migrations apply` on the resolved database. | Wrangler tracks applied migrations in the database itself. |
| **`PIN_PEPPER`** | Before the deploy: if the Worker does not exist (both the `scripts/<name>/secrets` and `services/<name>` endpoints say "not found"), or it exists and `wrangler secret list` does not list `PIN_PEPPER`, generate 32 random bytes (`crypto.randomBytes`, base64url), mask the value (`::add-mask::`) and pipe it to `wrangler secret put PIN_PEPPER` on **stdin**. After the deploy, verify it is still there. | Set **only if absent**; an existing pepper is never replaced, because that would invalidate every PIN. Any ambiguous API answer fails the run without touching the secret. The value exists only in that one process's memory: it is never in argv, env vars, files, outputs, artifacts or logs. |
| Public URL | Taken from wrangler's deploy output file; fallback `https://<worker>.<subdomain>.workers.dev` from the Workers subdomain API. | No repo variable needed. |

**Ordering for the pepper.** A secret can only be attached to an existing Worker, and the app must
never serve auth without a pepper. We therefore set the pepper *before* `wrangler deploy`:

1. On the very first deploy the Worker does not exist yet. `wrangler secret put` then creates an
   empty placeholder Worker (`export default { fetch() {} }`, which answers every request with an
   error and has no auth code) and attaches the secret to it.
2. `wrangler deploy` uploads the real code, which inherits the secret. `secrets.required:
   ["PIN_PEPPER"]` in `env.staging` / `env.production` of `wrangler.jsonc` makes wrangler and the
   Cloudflare API **refuse to deploy** if the pepper is missing, so the real code can never go live
   without it.
3. The app additionally fails closed (500) if `PIN_PEPPER` is missing at runtime (ENH-0002).

So there is no window in which auth code runs without a pepper. (The build prints a harmless
"Missing required secrets: PIN_PEPPER" warning in CI, because CI has no `.dev.vars`.)

**A Worker secret cannot be read back** by anyone, including the pipeline, the dashboard or the
human. Nobody needs to know the production pepper. If it is ever lost or deleted, the next deploy
generates a new one, and every existing PIN in that environment stops working and must be reset
(see the runbook, "Rotate `PIN_PEPPER`").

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
| `_deploy.yml` (reusable) | called only | preflight (secrets, token, subdomain) → lint + unit gate → **provision D1** (find or create, inject id) → build for env → **D1 migrations** → **ensure `PIN_PEPPER`** (only if absent) → `wrangler deploy` → verify pepper → resolve URL → wait until reachable → Playwright smoke (`e2e/smoke/`) with `BASE_URL` = deployed URL |

Migrations run **before** the new code is deployed, so they must be additive / backward compatible
with the previous release (ADR-0001, architecture §7). Deploy jobs use `concurrency` without
cancellation so a migration is never interrupted.

### Production gates (no deploy without an explicit trigger)

No GitHub settings are involved (amended 2026-11-25: the repo variable `PRODUCTION_DEPLOY_ENABLED`
and the pre-created `production` environment with reviewers were removed, because the human will not
configure GitHub). The gates live in `deploy-production.yml` itself:

1. **Explicit trigger only:** `deploy-production.yml` triggers only on a pushed tag `v*.*.*` or a
   manual `workflow_dispatch`. A merge to `main` never deploys production (`deploy-staging.yml` is
   the only workflow on `push: main`).
2. **Who triggers:** team rule, not a setting. Only the Scrum Master pushes a release tag or starts
   the workflow, and only after the human's explicit "go" in the conversation (CLAUDE.md hard rule
   4). For the first release that "go" is mandatory; afterwards the release policy in
   `team/PRODUCT.md` applies.
3. **Format and origin:** the tag must match `vX.Y.Z`, exist, and point to a commit on `main`. A
   manual run must use the workflow definition from `main`.
4. **Staging first:** the tagged commit must have a successful `Deploy staging` run on `main`
   (looked up with `gh run list`, `actions: read`). So production only ever gets exactly what
   passed staging deploy and smoke.
5. **No GitHub environments:** the deploy job has no `environment:` key. GitHub auto-creates
   referenced environments, and environments are not available on private repos of the Free plan,
   so referencing one adds nothing but uncertainty. Secrets are repository secrets. The deployed URL
   is written to the run summary instead. If the human later wants a reviewer gate, adding
   `environment: production` (with a required reviewer) to `_deploy.yml` is a one-line change.

Residual risk, accepted: anyone with write access to the repo can push a `v*` tag. In this repo
only the agent team and the human have write access, and the team rule above governs tags. A tag
ruleset (Settings → Rules) could restrict tag creation, but would need the human to configure
GitHub, which we explicitly avoid.

### Secrets and variables

| Name | Kind | Where | Used by |
|---|---|---|---|
| `CLOUDFLARE_API_TOKEN` | secret | GitHub repository secret | deploy jobs only (provisioning, migrations, deploy) |
| `CLOUDFLARE_ACCOUNT_ID` | secret | GitHub repository secret | deploy jobs only |
| `PIN_PEPPER` | Worker secret | Cloudflare, per Worker; generated by the deploy pipeline on first deploy | the Worker at runtime |

There are no GitHub repo variables and no GitHub environments.

- **`PIN_PEPPER` is generated by the pipeline, once per environment** (see "Automatic
  provisioning"). It is never stored in GitHub (not a GitHub secret, variable, output or artifact),
  is different per environment (each is generated independently), and is never overwritten by a
  deploy. Locally it is in `.dev.vars` (gitignored; created from `.dev.vars.example` on first
  `npm run dev`). **Rotating or losing `PIN_PEPPER` invalidates every PIN and pending account
  request in that environment.**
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
- The human's one-time setup is three steps (open Workers & Pages once, create the token, add two
  GitHub secrets); see `docs/runbook.md#first-time-setup`. Until then `deploy-staging.yml` fails
  at the preflight step with an explanatory error, while `ci.yml` stays green. The first successful
  staging deploy creates `skillquest-staging-db` and the staging pepper; the first production
  deploy does the same for production.
- The deploy token can create D1 databases and Workers in the account (it needs to, for
  self-provisioning). It still cannot touch DNS, zones, KV, R2 or users.
- Nobody knows the peppers. Tools that need one outside the Worker (the admin-bootstrap script,
  TASK-0006) must therefore not depend on a human-held copy for staging/production. Resolved by
  [ADR-0003](0003-admin-bootstrap.md): one-time setup codes, the PIN is hashed inside the Worker.
- Rollback of code is `wrangler rollback`; rollback of data is D1 Time Travel (7 days). Because
  migrations run first, a code rollback must stay compatible with the newer schema, so migrations
  stay additive.
- No external uptime service is used yet; an hourly GitHub Actions health check is proposed
  separately (TASK-0012).
- Smoke specs in `e2e/smoke/` must only read (no seeded data), so they can run against production.

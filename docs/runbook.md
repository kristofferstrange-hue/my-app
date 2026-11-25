# Runbook

Owner: devops-engineer. Background and rationale: [ADR-0002](adr/0002-hosting.md).

| Env | Worker | D1 | URL |
|---|---|---|---|
| staging | `my-app-staging` | `my-app-staging-db` | `https://my-app-staging.<account-subdomain>.workers.dev` |
| production | `my-app` | `my-app-db` | `https://my-app.<account-subdomain>.workers.dev` |

All `wrangler` commands below run from the repo root with Node 22 after `npm ci`. Run them either
logged in (`npx wrangler login`, browser OAuth) or with `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` set in the shell. Always pass `--config wrangler.jsonc` for D1 and secret
commands (it bypasses the build's redirected config).

## Secrets and variables (names only)

| Name | Where | Notes |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | GitHub Actions secret | Custom token: Account → Workers Scripts: Edit, D1: Edit, Account Settings: Read. One account only. Set an expiry. |
| `CLOUDFLARE_ACCOUNT_ID` | GitHub Actions secret | Cloudflare dashboard → Workers & Pages → Account ID |
| `PIN_PEPPER` | Cloudflare Worker secret, per env | `wrangler secret put` (below). Never in GitHub or the repo. |
| `PRODUCTION_DEPLOY_ENABLED` | GitHub repo variable | `true` only after the human's "go" for the first production release |
| `STAGING_URL`, `PRODUCTION_URL` | GitHub repo variables (optional) | Fallback URLs for smoke tests |

## First-time setup

Done once by the human (needs a Cloudflare login). Devops then commits the database IDs.

1. **workers.dev subdomain:** Cloudflare dashboard → Workers & Pages. If asked, choose the account
   subdomain. It determines the URLs above.
2. **API token:** My Profile → API Tokens → Create Token → Custom token with the three permissions
   in the table above, Account Resources = this account only. Copy the token once.
3. **GitHub:** Settings → Secrets and variables → Actions → add secrets `CLOUDFLARE_API_TOKEN` and
   `CLOUDFLARE_ACCOUNT_ID`.
4. **GitHub environments:** Settings → Environments → create `staging` and `production`.
   For `production`: deployment branches and tags = `main` and tag pattern `v*`; add yourself as
   required reviewer if available on your plan.
5. **D1 databases:**
   ```bash
   npx wrangler d1 create my-app-staging-db --location weur
   npx wrangler d1 create my-app-db --location weur
   ```
   Each prints a `database_id` (not secret). Replace `REPLACE_WITH_STAGING_D1_ID` and
   `REPLACE_WITH_PRODUCTION_D1_ID` in `wrangler.jsonc` with them (devops commits this).
6. **First staging deploy:** merge to `main` (or Actions → Deploy staging → Run workflow).
7. **`PIN_PEPPER` per environment** (after the Worker exists, i.e. after its first deploy):
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"   # generate; do not save it anywhere shared
   npx wrangler secret put PIN_PEPPER --env staging --config wrangler.jsonc         # paste at the prompt
   npx wrangler secret put PIN_PEPPER --env production --config wrangler.jsonc     # a DIFFERENT value
   ```
   Use a different value per environment. Keep a copy in a password manager: the admin-bootstrap
   script (TASK-0006) needs it to hash the first admin's PIN.
8. **Production go:** when the human approves the first release, set the repository variable
   `PRODUCTION_DEPLOY_ENABLED=true`.

## Deploy

**Staging** — automatic on every push to `main` (`deploy-staging.yml`). Manual re-run:
Actions → Deploy staging → Run workflow. Steps: preflight → lint + unit tests → build
(`CLOUDFLARE_ENV=staging`) → D1 migrations → `wrangler deploy` → reachability wait → smoke suite.

**Production** — only after the gates in ADR-0002 (first release: human's "go"):
```bash
git checkout main && git pull
git tag -a v0.1.0 -m "v0.1.0" && git push origin v0.1.0
```
or Actions → Deploy production → Run workflow → tag `v0.1.0`. The guard checks
`PRODUCTION_DEPLOY_ENABLED`, the tag format and that the tag is on `main`. Then build → migrations →
deploy → smoke against the production URL.

**Manual deploy from a laptop (emergency only):**
```bash
CLOUDFLARE_ENV=staging npm run build
npx wrangler d1 migrations apply DB --remote --env staging --config wrangler.jsonc
npx wrangler deploy
```

## Verify a deployment

```bash
curl -s https://my-app-staging.<account-subdomain>.workers.dev/api/health   # {"status":"ok","db":"ok","version":"<sha>"}
BASE_URL=https://my-app-staging.<account-subdomain>.workers.dev npm run test:smoke
```

## Rollback

**Code** (instant, no rebuild):
```bash
npx wrangler deployments list --name my-app            # find the previous version id
npx wrangler rollback <version-id> --name my-app -m "reason"
```
(`--name my-app-staging` for staging.) Migrations are not rolled back by this; that is why every
migration must stay compatible with the previous code.

**Data** (D1 Time Travel, last 7 days on the free plan):
```bash
npx wrangler d1 time-travel info my-app-db --env production --config wrangler.jsonc
npx wrangler d1 time-travel restore my-app-db --timestamp=2026-11-25T08:00:00Z --env production --config wrangler.jsonc
```
Restoring overwrites everything written after that time (progress, users, sessions).

**Bad release in general:** roll back code first, file an S1/S2 bug, fix forward on a
`fix/<ID>-slug` branch, tag a new patch version.

## Logs

- Live: `npx wrangler tail my-app --format pretty` (or `my-app-staging`).
- Stored: Workers Logs are enabled (`observability.enabled`): dashboard → Workers & Pages → the
  Worker → Logs. Free plan keeps a limited daily volume for a few days.
- CI: GitHub → Actions → the run. Failed Playwright runs upload `playwright-report-*` artifacts.
- The app must never log PINs, session tokens, `PIN_PEPPER` or raw IPs.

## Rotating secrets

- **`CLOUDFLARE_API_TOKEN`:** create a new token with the same permissions, update the GitHub
  secret, then revoke the old token. No app impact.
- **`PIN_PEPPER`:** `npx wrangler secret put PIN_PEPPER --env <env> --config wrangler.jsonc`.
  **This invalidates every stored PIN and every pending account request in that environment.**
  Every user must get a new PIN from the admin, and the admin must be re-created with the
  bootstrap script. Only rotate if the pepper leaked.

## Database operations

```bash
npx wrangler d1 migrations list DB --remote --env staging --config wrangler.jsonc     # pending migrations
npx wrangler d1 execute DB --remote --env staging --config wrangler.jsonc --command "SELECT count(*) FROM users"
npx wrangler d1 export DB --remote --env production --config wrangler.jsonc --output backup.sql   # do not commit
```

## Monitoring and limits

- Free-plan limits and our usage: ADR-0002. Check dashboard → Workers & Pages → Metrics and
  D1 → Metrics if errors appear (free plan returns errors at the limit, never bills).
- Uptime: no automated check yet (TASK-0012). Until then, smoke tests after each deploy plus
  manual `curl …/api/health`.

## Incidents

1. Confirm: `/api/health`, `wrangler tail`, recent deploys in Actions.
2. Mitigate: rollback (above). If data is damaged, Time Travel restore.
3. File an S1 bug with `py -3 scripts/backlog.py new bug "..." --severity S1 --component infra`.
4. The Scrum Master informs the human.

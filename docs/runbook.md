# Runbook

Owner of the content: `devops-engineer`. Edited for clarity by `tech-writer`. Background and
rationale: [ADR-0002](adr/0002-hosting.md). Stack and auth design: [ADR-0001](adr/0001-stack.md).

> **Status:** deploy, rollback, logs, secrets and migrations are filled in from TASK-0001. Sections
> still marked **TODO** depend on features that are not built yet (TASK-0006, ENH-0003) or on an open
> decision (TASK-0010). Do not run a command from a section that is still marked TODO.

All `wrangler` commands below run from the repo root with Node 22 after `npm ci`. Run them either
logged in (`npx wrangler login`, browser OAuth) or with `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` set in the shell. Always pass `--config wrangler.jsonc` for D1 and secret
commands, because it bypasses the build's redirected config.

## Environments

| Env | Runs as | Database | URL | Deployed by |
|---|---|---|---|---|
| local | `npm run dev` | local D1 in `.wrangler/state` | `http://localhost:5173` | developer |
| staging | Worker `skillquest-staging` | D1 `skillquest-staging-db` | `https://skillquest-staging.<account-subdomain>.workers.dev` | CI on every merge to `main` |
| production | Worker `skillquest` | D1 `skillquest-db` | `https://skillquest.<account-subdomain>.workers.dev` | manual workflow or `v*` tag, after the human's "go" |

Worker names come from the product name SkillQuest (the GitHub repo stays `my-app`). The human
chooses `<account-subdomain>` before the first deploy ([First-time setup](#first-time-setup)).

Check what is deployed: `GET /api/health` returns `{status, db, version}`. `version` is the short
git SHA of the build.

## Secrets

Names only. Values never go in the repo, the backlog or this file.

| Name | Where | Purpose |
|---|---|---|
| `PIN_PEPPER` | Cloudflare Worker secret, per environment, set with `wrangler secret put`. Locally in `.dev.vars` (gitignored). Never in GitHub. | Pepper for PIN hashes and rate-limit client keys |
| `CLOUDFLARE_API_TOKEN` | GitHub Actions secret | Deploys and D1 migrations from CI. Custom token: Account → Workers Scripts: Edit, D1: Edit, Account Settings: Read. One account only. Set an expiry. |
| `CLOUDFLARE_ACCOUNT_ID` | GitHub Actions secret | Deploys and D1 migrations from CI. Dashboard → Workers & Pages → Account ID. |
| `PRODUCTION_DEPLOY_ENABLED` | GitHub repo variable (not secret) | `true` only after the human's "go" for the first production release |
| `STAGING_URL`, `PRODUCTION_URL` | GitHub repo variables (optional) | Fallback URLs for the smoke tests |

Each environment has a **different** `PIN_PEPPER`. Keep a copy in a password manager: the
admin-bootstrap script (TASK-0006) needs it.

**Rotate `CLOUDFLARE_API_TOKEN`:** create a new token with the same permissions, update the GitHub
secret, then revoke the old token. No app impact. For `PIN_PEPPER`, see
[Rotate `PIN_PEPPER`](#rotate-pin_pepper).

## Deploy

### First-time setup

Done once by the human (needs a Cloudflare login). Devops then commits the database IDs.

1. **workers.dev subdomain:** Cloudflare dashboard → Workers & Pages. If asked, choose the account
   subdomain. It determines the URLs above.
2. **API token:** My Profile → API Tokens → Create Token → Custom token with the three permissions
   in [Secrets](#secrets), Account Resources = this account only. Copy the token once.
3. **GitHub secrets:** Settings → Secrets and variables → Actions → add `CLOUDFLARE_API_TOKEN` and
   `CLOUDFLARE_ACCOUNT_ID`.
4. **GitHub environments:** Settings → Environments → create `staging` and `production`. For
   `production`: deployment branches and tags = `main` and tag pattern `v*`; add yourself as
   required reviewer if your plan allows it.
5. **D1 databases:**
   ```bash
   npx wrangler d1 create skillquest-staging-db --location weur
   npx wrangler d1 create skillquest-db --location weur
   ```
   Each prints a `database_id` (not secret). Replace `REPLACE_WITH_STAGING_D1_ID` and
   `REPLACE_WITH_PRODUCTION_D1_ID` in `wrangler.jsonc` with them (devops commits this). Deploys
   refuse to run while a placeholder is present.
6. **First staging deploy:** merge to `main`, or Actions → Deploy staging → Run workflow.
7. **`PIN_PEPPER` per environment**, after the Worker exists (after its first deploy):
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"   # generate; do not save it anywhere shared
   npx wrangler secret put PIN_PEPPER --env staging --config wrangler.jsonc         # paste at the prompt
   npx wrangler secret put PIN_PEPPER --env production --config wrangler.jsonc     # a DIFFERENT value
   ```
8. **Production go:** when the human approves the first release, set the repository variable
   `PRODUCTION_DEPLOY_ENABLED=true`.

### Staging

Every merge to `main` deploys to staging through `deploy-staging.yml` (reusable pipeline
`_deploy.yml`). Steps: preflight (secrets present, D1 ID filled in) → lint + unit tests → build
with `CLOUDFLARE_ENV=staging` → D1 migrations → `wrangler deploy` → wait until reachable → smoke
suite against the staging URL, with `EXPECTED_VERSION` set to the deployed SHA.

- **See the run:** GitHub → Actions → Deploy staging.
- **Re-run a failed deploy:** open the run → Re-run failed jobs, or Actions → Deploy staging → Run
  workflow. Two staging deploys never run at once, and a running one is never cancelled (migrations).

### Production

Production deploys only from `deploy-production.yml`, started by hand or by a `v*` tag. The
**first** production release needs the human's explicit "go". After that, the release policy in
[`team/PRODUCT.md`](../team/PRODUCT.md#release-policy) applies.

```bash
git checkout main && git pull
git tag -a v0.1.0 -m "v0.1.0" && git push origin v0.1.0
```

Or Actions → Deploy production → Run workflow → tag `v0.1.0`. The guard job checks
`PRODUCTION_DEPLOY_ENABLED`, the tag format `vX.Y.Z` and that the tag is on `main`. Then build →
migrations → deploy → smoke against the production URL (read-only, `E2E_ENV=production`).

### Manual deploy from a laptop (emergency only)

```bash
CLOUDFLARE_ENV=staging npm run build
npx wrangler d1 migrations apply DB --remote --env staging --config wrangler.jsonc
npx wrangler deploy
```

### Verify a deployment

```bash
curl -s https://skillquest-staging.<account-subdomain>.workers.dev/api/health   # {"status":"ok","db":"ok","version":"<sha>"}
BASE_URL=https://skillquest-staging.<account-subdomain>.workers.dev npm run test:smoke
```

## Roll back

**Code** (instant, no rebuild):

```bash
npx wrangler deployments list --name skillquest            # find the previous version id
npx wrangler rollback <version-id> --name skillquest -m "reason"
```

Use `--name skillquest-staging` for staging. Confirm with `GET /api/health`: `version` must show the
older SHA.

Migrations are **not** rolled back by this. Migrations run before the deploy, so the previous code
must keep working with the newer schema. That is why every migration stays additive and backward
compatible. A Worker rollback therefore does not need a database rollback.

**Bad migration or damaged data:** restore with D1 Time Travel (see
[D1 backups and restore](#d1-backups-and-restore)), then fix forward.

**Bad release in general:** roll back the code first, file an S1/S2 bug, fix forward on a
`fix/<ID>-slug` branch, and tag a new patch version.

## Logs

- **Live:** `npx wrangler tail skillquest --format pretty` (or `skillquest-staging`).
- **Stored:** Workers Logs are enabled (`observability.enabled`): dashboard → Workers & Pages →
  the Worker → Logs. The free plan keeps a limited daily volume for a few days.
- **CI:** GitHub → Actions → the run. Failed Playwright runs upload `playwright-report-*` artifacts.
- The app must never log PINs, session tokens, `PIN_PEPPER` or raw IPs.

### Monitoring and limits

- Free-plan limits and our expected usage: [ADR-0002](adr/0002-hosting.md). Check dashboard →
  Workers & Pages → Metrics, and D1 → Metrics, if errors appear. On the free plan a limit returns
  errors; it never bills.
- Uptime: no automated check yet (TASK-0012, waiting for a stakeholder decision). Until then:
  smoke tests after each deploy, plus a manual `curl …/api/health`.

## D1 migrations

- Migrations are plain SQL files in `migrations/`, named `NNNN_name.sql`. Create one with
  `npx wrangler d1 migrations create DB <name> --config wrangler.jsonc`.
- CI applies them before each deploy:
  `npx wrangler d1 migrations apply DB --remote --env <env> --config wrangler.jsonc`.
- Locally: `npm run db:migrate:local`.
- **Which are pending:** `npx wrangler d1 migrations list DB --remote --env staging --config wrangler.jsonc`.
- **Apply by hand:** `npm run db:migrate:staging` (or `db:migrate:production`), with Cloudflare
  credentials in the shell.
- **Ad-hoc query:**
  `npx wrangler d1 execute DB --remote --env staging --config wrangler.jsonc --command "SELECT count(*) FROM users"`.

## D1 backups and restore

- **Time Travel** (built in, the last 7 days on the free plan), no setup needed:
  ```bash
  npx wrangler d1 time-travel info skillquest-db --env production --config wrangler.jsonc
  npx wrangler d1 time-travel restore skillquest-db --timestamp=2026-11-25T08:00:00Z --env production --config wrangler.jsonc
  ```
  A restore overwrites everything written after that time (progress, users, sessions).
- **Manual export** (for example before a risky migration). Never commit the file:
  ```bash
  npx wrangler d1 export DB --remote --env production --config wrangler.jsonc --output backup.sql
  ```

## Create the first admin

There is no HTTP endpoint for this. Use the script (TASK-0006, not built yet):

```bash
npm run admin:create -- --env local
```

- It prompts for username and PIN. The PIN is not shown on screen.
- For `--env staging` or `--env production`, it needs that environment's `PIN_PEPPER` in the
  environment and refuses to run without it.
- It stops with an error if the username already exists.

**TODO(TASK-0006):** how to provide the staging or production pepper to the script safely.

## Rotate `PIN_PEPPER`

> **Warning: rotating the pepper invalidates every PIN in that environment.** Nobody can sign in
> with their old PIN afterwards.

The pepper is part of every PIN hash. A new pepper means:

| Data | Effect |
|---|---|
| User PINs (`users.pin_hash`) | All stop working. Every user needs a new PIN. |
| Pending account requests | Their PINs stop working too. Reject them and ask the children to request again. |
| Existing sessions | Not affected. Session tokens are hashed with SHA-256 only, without the pepper. |
| Rate-limit counters | Client keys change, so per-client counters start from zero. |

Only rotate when the pepper may have leaked.

Steps:

1. Make sure an admin is **signed in** in that environment (existing sessions survive the rotation).
2. Generate a new value and set it:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   npx wrangler secret put PIN_PEPPER --env <env> --config wrangler.jsonc
   ```
   The secret takes effect immediately; no redeploy is needed. Store the new value in the password
   manager and delete the old one.
3. The signed-in admin sets a new PIN for every user, including themselves, in the admin console.

If no admin session is left, there is no designed recovery path yet (see TASK-0010).

## Reset a forgotten PIN

For a learner: an admin edits the user in the admin console and sets a new PIN. This signs the
user out on all devices. See the [admin guide](admin-guide.md#edit-a-user).

For an admin: another admin can reset it the same way. If the only admin forgot their PIN,
there is no designed recovery path yet (see TASK-0010).

## Login is rate-limited

Symptom: sign-in returns `429 RATE_LIMITED` and the UI says "Too many tries, wait N minutes".

The limits (ADR-0001):

- **Per username:** 5 failed attempts in 15 minutes lock that username for 15 minutes.
- **Per client:** 20 failed attempts in 15 minutes block that client. The client key is an HMAC
  of IP + date, so raw IPs are never stored.
- **Account requests:** at most 3 per client per hour, and at most 20 pending in total.

What to do:

1. **Wait.** Locks end by themselves after 15 minutes.
2. **Forgot PIN?** Reset it (see above).
3. **Many locks for one username that nobody is using?** Someone may be guessing. Leave the lock
   in place and check the logs.

**TODO(ENH-0003):** whether an operator may clear a lock early (for example by deleting the
`login_attempts` row with `wrangler d1 execute`), and the exact safe command. Not decided yet.

## Incidents

Severity triage follows [`team/WORKING_AGREEMENT.md`](../team/WORKING_AGREEMENT.md#severity): an S1
(site down, data loss, security, core flow blocked) interrupts the sprint.

1. **Confirm:** `GET /api/health`, `npx wrangler tail`, recent deploys in GitHub Actions.
2. **Mitigate:** roll back the code ([Roll back](#roll-back)). If data is damaged, restore with
   Time Travel.
3. **File a bug:** `py -3 scripts/backlog.py new bug "..." --severity S1 --component infra`
   (`python3` on non-Windows machines).
4. **Tell:** the Scrum Master informs the human.

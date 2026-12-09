# Public-repo readiness audit (TASK-0058)

Date: 2026-12-09 · By: devops-engineer · Branch with fixes: `chore/public-repo-readiness`
(pushed, not merged) · Scope: every branch and tag on `origin` plus local branches (468 commits).

## Verdict: NO-GO today. GO after steps A to C below.

Nothing in the code or history is a live secret. **One thing must be fixed first:** in a public
repo, anyone can read GitHub Actions job summaries, and any signed-in GitHub user can download
run artifacts. Our deploy and "Admin access" workflows put the one-time **admin setup/recovery
code** in exactly those two places. Anyone could take over the parent's admin account with it.
The branch fixes this: the workflows now refuse to make a code while the repo is public.

| # | Must be done before switching to public | Who |
|---|---|---|
| A | Merge `chore/public-repo-readiness` into `main` (admin-code guard, SECURITY.md, personal-data scrub) | Tech Lead |
| B | Remove the leftover test accounts on **staging** (`kid-*`, `grown-*`, `e2e-qa-*`): their PINs are in the repo history and `grown-*` are staging **admins** (TASK-0024) | QA or Scrum Master, via the staging admin console |
| C | The human accepts the two personal items in history that cannot be removed without rewriting it (see section 2) | Human |

After A to C: **GO**. Then do the GitHub settings in section 6 straight after the switch.

## 1. Secrets in git history

Tools: `detect-secrets` 1.5.0 over the full patch history of all refs (lockfile and binaries
excluded), plus targeted searches for private keys, GitHub/AWS/Slack/Stripe/Google token
formats, Cloudflare API tokens, `PIN_PEPPER` values, setup codes, `.env`/`.dev.vars` files and
passwords. (gitleaks could not be fetched in this sandbox: no GitHub release downloads.)

**Result: no real secret was ever committed. Nothing needs rotating.**

| Found | Where | Verdict |
|---|---|---|
| `PIN_PEPPER=local-dev-pepper-change-me` | `.dev.vars.example` | Example value for local dev only. Staging and production peppers are generated in CI and live only in Cloudflare. |
| `test-pepper`, `test-pepper-for-integration-tests`, `PIN_PEPPER=example/mine/built` | unit tests | Test fixtures |
| Setup codes `7K3M-Q9TX-B2HD`, `ABCD-EFGH-JKMN`, `XXXX-XXXX-XXXX` and similar | unit tests, docs | Test fixtures and placeholders. Real codes were never committed. |
| Local seed accounts `admin`/`123456`, `learner`/`1234`; e2e PINs such as `2468`, `4321`, `246810` | `e2e/`, `src/worker/db/seed.ts` | Local test data. **But** some e2e runs once created users with these PINs on **staging**: see step B. |
| `CLOUDFLARE_API_TOKEN: 'test-token'` | script tests | Fixture |
| `.env` / `.dev.vars` | never committed (only the `.example` files) | OK |
| Private keys, GitHub/AWS/cloud tokens | none | OK |

Public identifiers (not secrets, listed for completeness):

- Cloudflare **account ID** and **D1 database IDs**: not in the repo. `wrangler.jsonc` has
  placeholders; the pipeline fills them in on the runner only.
- workers.dev subdomain in URLs: `skillquest.eikeli.workers.dev` (production) and
  `skillquest-staging.eikeli.workers.dev` (staging). About 120 mentions in docs, backlog and
  logs. Going public advertises these URLs (see section 4).
- Cloudflare Worker version IDs and GitHub Actions run/job IDs in the runbook and sprint logs. Harmless.

Old Actions runs: their job summaries become public too. Earlier setup/recovery codes in them work
only once, expire after 24 hours and are replaced by any newer code, so they are all dead now.
Deleting those runs is optional.

## 2. Personal data

| Item | Where | Status |
|---|---|---|
| Kids' real names or nicknames | none found. Test users are generic (`ola`, `kari`, `nora`, `marie`, `mamma`, `pappa`, `kid-*`) | OK |
| Production user data in test reports, logs, screenshots | none. No screenshots, logs or DB dumps were ever committed (only the mascot SVGs) | OK |
| Emails, phone numbers, IP addresses in files | only `you@example.com`, `t@example.invalid` and documentation IP ranges (198.51.100.x, 203.0.113.x) | OK |
| Owner's first name in `team/SETUP-GUIDE.md` | **scrubbed on the branch** (now "Your Name") | Fixed in current files; stays in history |
| A local Windows user folder path (contains the owner's Windows login name) in `team/sprints/sprint-01/log.md`, 3 times | **scrubbed on the branch** | Fixed in current files; stays in history |
| **Commit author email addresses** | 4 distinct addresses in history (by commit count): the bot/no-reply addresses `noreply@anthropic.com` (309) and dependabot (6), a placeholder `tech-lead@local` (1), and **the owner's personal email address** (152 commits) | **Will be public.** This cannot be undone without rewriting history (which we do not do). See step 3 in section 6 to stop it going forward. |

The GitHub username itself (`kristofferstrange-hue`) is already public on the owner's profile.

## 3. Workflows (public-repo safety)

| Check | Result |
|---|---|
| `pull_request_target` | not used anywhere. OK |
| Secrets reachable by fork PRs | No. CI (`ci.yml`) uses no secrets and has `contents: read`. Fork PRs never get repository secrets. Deploy workflows only run on push to `main`, a `v*.*.*` tag, or a manual run from `main`. OK |
| Least-privilege `permissions:` | every workflow sets `contents: read`. Only the production release guard adds `actions: read`. OK |
| Deploy only from main/tags | staging: push to `main` plus `if: github.ref == 'refs/heads/main'`; production: tag `vX.Y.Z` that must be on `main` with green CI and staging (release guard), or a manual run from `main`; admin-access: manual from `main` only. OK |
| Third-party actions pinned | `actions/checkout`, `actions/setup-node`, `actions/upload-artifact` are all pinned to full commit SHAs. Dependabot updates them. OK |
| Script injection (`${{ }}` inside `run:`) | none; all inputs reach scripts through `env:`. OK |
| `persist-credentials: false` on checkout | everywhere. OK |
| Secrets passed to the reusable workflow | named explicitly (no `secrets: inherit`). OK |
| **Admin code in job summary + artifact** | **Problem → fixed on the branch** (see below) |
| Smoke container image | `mcr.microsoft.com/playwright:v1.65.1-noble` is pinned by tag, not digest. Low risk (official Microsoft image); a test keeps it in sync with Playwright. Optional: pin by digest later. |

**The fix (branch `chore/public-repo-readiness`):** `.github/scripts/cf-deploy.mjs` now refuses
to generate an admin setup or recovery code in GitHub Actions unless the workflow passes
`REPO_VISIBILITY=private` (from `github.event.repository.visibility`). Unknown counts as public
(fails closed). In a public repo the deploy step skips with a warning and the deploy still
succeeds; `admin-access.yml` fails with a clear message. 7 new tests (and a check that the guard
catches a regression) in `scripts/admin-code.test.mjs`.

**Side effect the human must know:** while the repo is public, a forgotten **admin** PIN can no
longer be reset with the one-click "Admin access" workflow. There is a manual fallback in
`docs/runbook.md#reset-a-forgotten-pin` (needs a computer with the Cloudflare token). The proper
fix is TASK-0059 (tech-lead design). Kids' PINs are still reset by the parent in the admin
console as before. Today both staging and production already have an admin, so no first-time
setup code is needed.

Good news: GitHub Actions minutes on standard runners are free for public repos. If the current
billing block comes from used-up private-repo minutes, going public should let CI run again.
Pushes to `main` will then also deploy to staging automatically again.

## 4. Security that relied on the code being secret

Nothing in the app depends on the code staying secret:

- No hard-coded admin paths, debug or test-only endpoints. The Worker routes are `/api/health`,
  `/api/auth`, `/api/me`, `/api/setup`, `/api/admin` (behind `requireAdmin`), `/api/apps`; any
  other `/api/*` gives 404.
- PINs: PBKDF2 with a secret per-environment pepper that exists only in Cloudflare. Knowing the
  algorithm does not help without it.
- Seed accounts are local only (`seed-local.mjs` refuses `--remote`/`--env`).
- HTTPS-only redirect, CSP, HSTS, `nosniff`, Referrer-Policy, CSRF guard and rate limits on
  login, setup and account requests are in place.
- `/api/health` shows only status and the commit SHA (public anyway once the repo is).

Exposure that grows because a public repo **advertises the production URL**, but that is not
caused by the code being public: **BUG-0038 (S3)**. 5 wrong PINs per 15 minutes per username
still allows about 480 guesses a day, so a 4-digit kid PIN for a known username could be guessed
in about 10 days by a patient attacker who rotates IP addresses. The "request an account" form
also tells anyone whether a username exists, without a limit. Recommended for the next sprint;
not a blocker for going public.

## 5. Licence options (human decides; no LICENSE file added)

Without a LICENSE file the code is "all rights reserved": people can read it but not legally
reuse it. Plain-language options:

| Option | What it means | Good fit if |
|---|---|---|
| **No licence** (default) | Others may look, but may not copy or reuse | You only want transparency or to show the project |
| **MIT** | Anyone may reuse it for anything, including in paid products, as long as they keep your name and the licence text | You want others to learn from and reuse it freely (most common choice) |
| **Apache-2.0** | Like MIT, plus explicit patent protection and a notice of changes | Same as MIT, with a slightly more formal licence |
| **AGPL-3.0** | Reuse is allowed, but anyone who runs a changed copy as a website must publish their changes under the same licence | You want improvements to stay open and to stop closed commercial copies |

Recommendation: **MIT** if the aim is sharing, **no licence** if the aim is only showing. All
audio is our own code (`docs/audio-credits.md`) and the mascot is our own artwork, so no
third-party asset blocks any option. Note that `package.json` has no `license` field yet;
add `"license": "MIT"` (or `"UNLICENSED"`) together with the file.

`SECURITY.md` (how to report a security problem privately) is on the branch.

## 6. Steps for the human in GitHub (in this order)

Do steps A to C from the verdict first. Then, on github.com, open the repository
`kristofferstrange-hue/my-app`:

1. **Settings → General → Danger Zone → Change repository visibility → Make public.** Type the
   repository name to confirm.
2. **Settings → Code security** (it may be called "Code security and analysis"): turn **on**
   - **Private vulnerability reporting** (lets people report problems privately, as SECURITY.md says),
   - **Dependabot alerts** and **Dependabot security updates**,
   - **Secret scanning** and **Push protection** (blocks a push that contains a password or token).
3. **Your own profile (not the repo): Settings → Emails →** tick **Keep my email addresses
   private** and **Block command line pushes that expose my email**. Then ask the Scrum Master to
   switch your computer's git email to the `…@users.noreply.github.com` address GitHub shows
   there, **before** your next push. Otherwise the block stops your pushes.
4. **Settings → Actions → General:**
   - "Fork pull request workflows from outside collaborators" → **Require approval for all
     outside collaborators**.
   - "Workflow permissions" → **Read repository contents and packages permissions**, and leave
     "Allow GitHub Actions to create and approve pull requests" **off**.
   - Click **Save** under each section.
5. **Settings → Rules → Rulesets → New ruleset → New tag ruleset:** name it `release tags`,
   Enforcement **Active**, Target tags → **Add target → Include by pattern** → `v*`. Tick
   **Restrict creations**, **Restrict updates**, **Restrict deletions**. Under Bypass list
   add **Repository admin** (that is you, so the team can still release with your account).
   **Create.**
6. **Settings → Rules → Rulesets → New ruleset → New branch ruleset:** name it `main`,
   Enforcement **Active**, Target branches → **Include default branch**. Tick **Restrict
   deletions** and **Block force pushes**. Bypass list: **Repository admin**. **Create.**
   (We do not turn on "require pull request" or "require status checks" yet: the team merges
   to `main` directly and CI is currently blocked, so that would stop all work.)
7. **Optional:** Settings → Environments → New environment `production` with yourself as
   **required reviewer**. Our workflows do not use environments yet, so this has no effect
   until the tech lead wires it in (would mean you click "Approve" for each production deploy).
8. **Optional:** Actions tab → open old runs of "Admin access" or of the first deploys → "…" →
   **Delete workflow run**. Only tidiness: the codes in them are all expired.

## Files changed on the branch

- `.github/scripts/cf-deploy.mjs`, `.github/workflows/_deploy.yml`,
  `.github/workflows/admin-access.yml`: public-repo guard for admin codes
- `scripts/admin-code.test.mjs`: 7 new tests (76/76 script tests pass)
- `SECURITY.md` (new), `docs/runbook.md` (public-repo notes on admin codes)
- `team/SETUP-GUIDE.md`, `team/sprints/sprint-01/log.md`: personal data scrubbed
- Backlog: TASK-0058 (this audit), TASK-0059 (private code delivery), BUG-0038 (slow PIN
  guessing), note on TASK-0024 (staging test-account cleanup)

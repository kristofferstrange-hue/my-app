# Sprint 00 — Bootstrap — log

Goal: stack chosen, backlog seeded, dev env + CI/CD in place, walking skeleton live on a public
Cloudflare URL, first test report logged.

Note for all agents: on this Windows machine `python3` is not on PATH. Use `py -3 scripts/backlog.py ...`
(or `python scripts/backlog.py ...`).

## Entries

## Handoff — tech-lead — ADR-0001, architecture, backlog seed (TASK-0001..0009, ENH-0001..0020, BUG-0001)
Outcome: done
Changed: `docs/adr/0001-stack.md`, `docs/architecture.md`, `team/backlog/*.md` (30 items); branch `chore/sprint0-architecture` squash-merged to `main` (also commits the Scrum Master's `team/PRODUCT.md` and this sprint folder).
Tests: n/a (no product code). Backlog CLI `list` checked: 30 items, 13 ready.
New backlog items: see list below.
Blockers / needs from human: none for tech-lead. Devops (TASK-0001) will need GitHub secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
Retro note: `--body-file` made seeding easy. `backlog.py set` crashes on the Windows cp1252 console (BUG-0001); work around it with `PYTHONIOENCODING=utf-8`.

**Stack:** TypeScript. One Cloudflare Worker (static assets) serves a React 19 + Vite SPA and a Hono `/api`, with D1 (SQLite, plain SQL migrations), i18next (en/nb), PBKDF2 + pepper PIN hashing, D1-backed sessions and rate limits, Vitest (+ workers pool) and Playwright.

**Walking skeleton:** TASK-0002 (pinned).
**Bootstrap tasks (pinned):** devops TASK-0001 (dev env + CI/CD + hosting + ADR-0002), QA TASK-0003 (test strategy + e2e harness + smoke), writer TASK-0004 (docs skeleton).

Seeded items (points: S=1, M=3, L=5):

| ID | Title | Pts | Value | Status |
|---|---|---|---|---|
| TASK-0001 | Dev environment, CI/CD and Cloudflare hosting (ADR-0002) | 5 | 5 | ready |
| TASK-0002 | **Walking skeleton**: hello page + /api/health with D1, deployed to staging | 3 | 5 | ready |
| TASK-0003 | Test strategy, Playwright e2e harness and smoke suite | 3 | 5 | ready |
| TASK-0004 | Documentation skeleton | 1 | 4 | ready |
| TASK-0005 | Database schema and migrations | 3 | 5 | ready |
| ENH-0001 | i18n foundation (en/nb) | 3 | 4 | ready |
| ENH-0002 | Sign in with username and PIN | 3 | 5 | ready |
| ENH-0003 | Guessing PINs is blocked (rate limiting) | 1 | 5 | ready |
| TASK-0006 | Create the first admin with a script | 1 | 4 | ready |
| TASK-0007 | Learning-app plug-in contract, registry, progress API | 3 | 5 | ready |
| ENH-0004 | Landing page lists my learning apps | 3 | 5 | ready |
| ENH-0005 | Per-user language setting | 1 | 4 | ready |
| ENH-0006 | Request an account | 3 | 4 | ready |
| ENH-0007 | Admin: list and create users | 3 | 4 | new |
| ENH-0008 | Admin: edit or delete a user | 3 | 4 | new |
| ENH-0009 | Admin: approve or reject account requests | 3 | 4 | new |
| ENH-0010 | Tell the time: read an analog clock | 5 | 5 | new |
| ENH-0011 | Tell the time: match digital to analog | 3 | 4 | new |
| ENH-0012 | Tell the time: points, streaks, levels | 3 | 4 | new |
| ENH-0013 | Tell the time: feedback on wrong answers | 1 | 5 | new |
| TASK-0008 | Security headers and CSP | 1 | 4 | new |
| ENH-0014 | Kid-friendly responsive layout / a11y | 3 | 3 | new |
| ENH-0015 | (later) Math game | 5 | 3 | new |
| ENH-0016 | (later) Grammar game | 5 | 2 | new |
| ENH-0017 | (later) Badges across games | 3 | 3 | new |
| ENH-0018 | (later) Admin sees kids' progress | 3 | 3 | new |
| ENH-0019 | (later) Tell the time: set the clock hands | 3 | 3 | new |
| ENH-0020 | (later) Daily goal and streak | 1 | 2 | new |
| TASK-0009 | (later) Scheduled purge of old rows | 1 | 2 | new |
| BUG-0001 | backlog.py set crashes on Windows console (S3, tooling) | 1 | – | new |

Bootstrap = 12 pts. Refined v1 after the skeleton = 21 pts, all ready, with dependencies in each
item. Order: TASK-0005, ENH-0001, ENH-0002, ENH-0003, TASK-0006, TASK-0007, ENH-0004, ENH-0005,
ENH-0006. Remaining v1 = 25 pts (estimated, still to refine). Later = 21 pts.
Note: the score ranks ENH-0003 above ENH-0002, but ENH-0003 depends on ENH-0002.

## Handoff — devops-engineer — TASK-0001
Outcome: done (pending tech-lead review; first deploy blocked on human setup)
Changed: branch `chore/TASK-0001-devenv-cicd`: `package.json` + lockfile, `.nvmrc` (22), `wrangler.jsonc` (local / `env.staging` / `env.production`, D1 binding `DB`, placeholder D1 ids), `vite.config.ts`, `vitest.config.ts` (projects unit / dom / worker), `playwright.config.ts` (`testDir: 'e2e'`, `BASE_URL`, projects desktop-chromium / mobile-chromium / smoke = `e2e/smoke/`), `tsconfig*.json`, `eslint.config.js`, Prettier config, `.dev.vars.example`, `.gitignore`, `config/app-version.ts`, `scripts/ensure-dev-vars.mjs`, placeholder `src/` (Hono JSON 404 for `/api/*`, React placeholder page) + `migrations/`, `.github/workflows/{ci,deploy-staging,deploy-production,_deploy}.yml`, `.github/actions/setup`, `.github/dependabot.yml`, `docs/adr/0002-hosting.md`, `docs/development.md`, `docs/runbook.md`.
Tests: `npm run lint` pass, `npm run typecheck` pass, `npm test` 3/3 pass (unit + Workers pool with local D1), `npm run build` pass, `npm audit --audit-level=high` 0 vulns. Playwright harness checked with a throwaway spec (since removed): dev mode 2/2 (desktop + mobile), CI mode via `vite preview` 1/1 smoke. Staging build + `wrangler deploy --dry-run` ok.
New backlog items: TASK-0012 (filed as TASK-0010, renumbered by tech-lead after an ID clash; hourly uptime check workflow; my write of it was denied by the permission classifier), TASK-0011 (`.env.example`; writing `.env.*` is denied by a permission rule; vars documented in `docs/development.md` instead).
Blockers / needs from human: one-time Cloudflare + GitHub setup, see `docs/runbook.md#first-time-setup`. (1) Choose the workers.dev subdomain. (2) Custom API token scoped to the account: Workers Scripts:Edit, D1:Edit, Account Settings:Read. (3) GitHub secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`; environments `staging`, `production` (production limited to `main` + `v*`, required reviewer if available). (4) `npx wrangler d1 create my-app-staging-db --location weur` and `npx wrangler d1 create my-app-db --location weur`, then send the two database_ids to devops to commit. (5) After the first staging deploy: `npx wrangler secret put PIN_PEPPER --env staging --config wrangler.jsonc` (and later `--env production`, with a different value). (6) At the first production "go": repo variable `PRODUCTION_DEPLOY_ENABLED=true`. URLs: `https://my-app-staging.<subdomain>.workers.dev`, `https://my-app.<subdomain>.workers.dev`. Also confirm or rename `my-app` before the first deploy.
Retro note: Corporate TLS inspection breaks npm/Playwright downloads on this machine. `NODE_OPTIONS=--use-system-ca` fixes it without disabling TLS (documented in development.md). `@cloudflare/vitest-pool-workers` is deprecated and was renamed `@cloudflare/vitest-plugin`.

## Handoff — qa-engineer — TASK-0003
Outcome: partial (harness and strategy done, now in-review; AC4 staging test report and AC5 axe check wait on TASK-0002/TASK-0001 and a new devDependency)
Changed: branch `chore/TASK-0003-test-harness`: `docs/testing.md` (new), `e2e/fixtures.ts`, `e2e/helpers/env.ts`, `e2e/helpers/api.ts`, `e2e/helpers/auth.ts`, `e2e/smoke/smoke.spec.ts`, `e2e/routing.spec.ts`, backlog `TASK-0003` (note, status in-review).
Tests: none executed. There is no app, no package.json and no node_modules yet. The specs were reviewed by hand against the Playwright 1.4x API (they use the `{ tag: '@smoke' }` test option, which needs Playwright >= 1.42). A scratchpad `tsc` check could not run because npm install stalled.
New backlog items: none
Blockers / needs from human: none. Needs from devops (TASK-0001): (1) devDependencies `@axe-core/playwright`, `@playwright/test` >= 1.42 and `@types/node`; (2) `test:smoke` = `playwright test --grep @smoke --project=chromium`; (3) Playwright projects `chromium`, `mobile` (Pixel 7) and `tablet` (Chromium 820x1180, touch), with `use.baseURL` from `BASE_URL` and no `webServer` when `BASE_URL` is remote; (4) pass `EXPECTED_VERSION=<sha>` to smoke after deploy; (5) GitHub secrets `E2E_ADMIN_USERNAME`/`_PIN` and `E2E_LEARNER_USERNAME`/`_PIN` for staging later. Needs from tech-lead: align architecture section 8 and TASK-0003 AC3 (`tests/e2e`) with `e2e/`. Developer (TASK-0002): routing.spec.ts already covers the SPA fallback and API 404, so add only the heading e2e.
Retro note: The worktree started from a stale commit without ADR-0001. Branching from `main` fixed it. Worktrees should be created from current `main`.

## Handoff — tech-writer — TASK-0004 (new: TASK-0010)
Outcome: done (stubs; set to in-review)
Changed: branch `chore/TASK-0004-docs-skeleton`: `README.md` (product README; scaffold guide stays in `team/HOW-TO-RUN.md`), `docs/README.md`, `docs/user-guide.md`, `docs/admin-guide.md`, `docs/runbook.md`, `docs/development.md` (heading skeleton only), `CONTRIBUTING.md`, `CHANGELOG.md`, `team/backlog/TASK-0004.md`, `team/backlog/TASK-0010.md`.
Tests: n/a (docs only). Relative links and heading anchors checked by hand.
New backlog items: TASK-0010 (no designed path to recover admin access after a forgotten admin PIN or a `PIN_PEPPER` rotation).
Blockers / needs from human: none.
Retro note: ADR-0001 and architecture.md made the stubs easy to keep honest. Parallel worktrees can collide: devops may also create `docs/development.md` and `docs/runbook.md` (TASK-0001 AC), and backlog IDs such as TASK-0010 may clash at merge.

## Handoff — tech-lead — TASK-0001, TASK-0003, TASK-0004 (review + merge; SkillQuest rename; TASK-0012)
Outcome: done (TASK-0001, TASK-0004 `done`; TASK-0003 `in-test`, AC4 staging test report open)
Changed: `main` squash commits `ea35a58` TASK-0001, `326fd83` TASK-0003, `0e673db` TASK-0004, `9a9ff30` SkillQuest rename. Review fixes: devops' uptime item renumbered TASK-0010 → TASK-0012 (writer's admin-recovery TASK-0010 kept, created first) with refs fixed in runbook/ADR-0002/log; TASK-0001 AC7 → `docs/adr/0002-hosting.md`; TASK-0003 AC3 + `docs/architecture.md` §8 → `e2e/` + `e2e/smoke/` (`@smoke`); `@axe-core/playwright` + `e2e/helpers/a11y.ts` + `e2e/a11y.spec.ts`; `tablet-chromium` project; `test:smoke` = `--project=smoke --grep @smoke`; `_deploy.yml` smoke step passes `EXPECTED_VERSION` + `E2E_ENV`; `/api/health` smoke test `test.fixme` until TASK-0002; `docs/testing.md` aligned with real project names/scripts and `@cloudflare/vitest-plugin`; `docs/runbook.md` + `docs/development.md` merged (writer structure, devops content, no TODO(devops) left); coming-soon links live; CHANGELOG lines for TASK-0001/0003. Rename: Workers `skillquest` / `skillquest-staging` (local `skillquest-local`), D1 `skillquest-db` / `skillquest-staging-db`, package `skillquest`, README/page title SkillQuest, `team/PRODUCT.md` Name + Public URL (delegated by SM). Branches `chore/TASK-0001-devenv-cicd`, `chore/TASK-0003-test-harness`, `chore/TASK-0004-docs-skeleton` and their worktrees deleted. Nothing pushed.
Tests: on `main` after a clean `npm ci`: lint pass, typecheck pass, `npm test` 3/3 pass, build pass, `npm audit --audit-level=high` 0. `npm run test:e2e` 12 passed, 3 skipped (health fixme × 3 projects). `CI=1 npm run test:smoke` (vite preview) 1 passed, 1 skipped. Re-run green after the rename.
New backlog items: TASK-0012 (renumbered from devops' TASK-0010; `new`, note "Stakeholder 2026-11-25: approved for a later sprint"; uptime workflow not written).
Blockers / needs from human: Cloudflare/GitHub first-time setup in `docs/runbook.md#first-time-setup` (now with the skillquest names) before the first push/deploy. TASK-0011 (`.env.example`) needs a human or a permission change.
Retro note: Parallel worktrees made ID clashes and duplicate docs predictable. Reserve IDs and assign file ownership in the sprint plan before fanning out.

## Handoff — developer — TASK-0002
Outcome: partial (AC1-4 and AC6 done locally, now in-review; AC5 staging waits on Cloudflare/GitHub credentials and the first deploy)
Changed: branch `feat/TASK-0002-walking-skeleton` (commit 35716db + log commit, not pushed): `src/worker/index.ts`, `src/worker/routes/health.ts` (+ `health.test.ts`), `src/shared/health.ts`, `src/client/{main.tsx,App.tsx,App.test.tsx,messages.ts,styles.css}`, `migrations/0001_init.sql` (no-op `SELECT 1`), `e2e/hello.spec.ts`, `e2e/smoke/smoke.spec.ts` (health `test.fixme` → `test`, heading smoke added, TODO ticked), `src/worker/index.test.ts` (describe renamed), `vitest.config.ts` (worker project: static `__APP_VERSION__` replace, because Vitest `define` becomes a Node-side globalThis assignment that does not reach workerd), `README.md`, `docs/testing.md`, `CHANGELOG.md`, `team/backlog/TASK-0002.md`. `.github/` and `wrangler.jsonc` untouched.
Tests: `npm run lint` pass; `npm run typecheck` pass; `npm test` 8/8 pass (4 files: unit, dom, worker with real local D1 + broken-binding 503 cases); `npm run build` pass; `npm run test:e2e` 21/21 pass (desktop/mobile/tablet, 0 skipped); `CI=1 npm run test:smoke` (vite preview) 3/3 pass.
New backlog items: none
Blockers / needs from human: none new. AC5 needs the first-time setup in `docs/runbook.md#first-time-setup`.
Retro note: The pre-wired Vitest worker project and e2e harness made this fast. The only snag was Vitest `define` not reaching workerd, fixed in vitest.config.ts.

## Handoff — tech-lead — TASK-0002 (review + merge)
Outcome: done (review pass, merged; TASK-0002 `in-test`, AC5 staging still open)
Changed: `main` squash commit `954266b` "TASK-0002: Walking skeleton: hello page + /api/health with D1". One review fix in `vitest.config.ts`: the worker-project plugin now replaces `__APP_VERSION__` only as a whole identifier (`/\b__APP_VERSION__\b/g`) and uses a function replacement, so `$` sequences in a version string are never expanded. Plugin verdict: sound. It is needed because Vitest turns `define` into Node-side globals that don't reach workerd. Without it, both worker test files fail with `ReferenceError: __APP_VERSION__ is not defined`. With `APP_VERSION=abc1234` the worker tests pass. `enforce: 'pre'`, the node_modules skip and `map: null` (replacements stay on the same line) are fine. Branch `feat/TASK-0002-walking-skeleton` and its worktree deleted. `.github/` and `wrangler.jsonc` untouched. Nothing pushed. The Scrum Master's uncommitted edits to `team/PRODUCT.md` and `team/WORKING_AGREEMENT.md` were left uncommitted.
Tests: on `main` after a clean `npm ci` (0 vulnerabilities): lint pass, typecheck pass, `npm test` 8/8 (4 files), build pass (no `__APP_VERSION__` left in `dist/`), `npm run test:e2e` 21/21 passed, 0 skipped, `CI=1 npm run test:smoke` 3/3.
New backlog items: none
Blockers / needs from human: AC5 needs the first-time Cloudflare/GitHub setup (`docs/runbook.md#first-time-setup`), or TASK-0001 auto-provision, plus the first deploy. After that, QA runs the staging smoke and moves TASK-0002 to `done`.
Retro note: The pre-wired `e2e/routing.spec.ts` already covered AC4 end to end, which made the review quick. Watch for `git merge --squash` plus a later edit: re-stage before committing.

## Handoff — devops-engineer — TASK-0001 follow-up (auto-provisioning; new: TASK-0013)
Outcome: done (on branch, for tech-lead review; not pushed)
Changed: branch `chore/TASK-0001-auto-provision`: new `.github/scripts/cf-deploy.mjs` (preflight / d1 / pepper / pepper-verify / url); `.github/workflows/_deploy.yml` (new order: preflight → gate → provision D1 → build → migrations → ensure PIN_PEPPER → deploy → verify pepper → URL → reachability → smoke; no `environment:`, no repo vars, placeholder hard-fail removed); `deploy-production.yml` (no `PRODUCTION_DEPLOY_ENABLED`; guard = `vX.Y.Z` tag that exists and is on main + a successful Deploy staging run on main for that SHA; manual dispatch only from main); `deploy-staging.yml` (dispatch only from main); `wrangler.jsonc` (placeholders `SET_BY_DEPLOY_PIPELINE_*`, `secrets.required: ["PIN_PEPPER"]` in staging/production); `docs/runbook.md` (first-time setup = 3 human steps, what the pipeline does, recovery table, lost pepper, manual deploy, rotation without showing the value, admin bootstrap TODO → TASK-0013); `docs/adr/0002-hosting.md` (amended: automatic provisioning, pepper ordering, production gates without GitHub settings, secrets table); `.dev.vars.example` comment; backlog TASK-0001 note, TASK-0013 new. Deleted 5 local `worktree-agent-*` branches at 749be88 (each had 0 commits outside main).
Tests: `npm run lint` pass, `npm run typecheck` pass, `npm test` 3/3 pass, `npm run build` pass (also with `CLOUDFLARE_ENV=staging`/`production`; the redirected config carries `secrets.required`). `cf-deploy.mjs` exercised end to end against a local mock Cloudflare API with the real wrangler 4.168.0: D1 create then reuse (staging + production), committed-id mismatch rejected, PIN_PEPPER created on a missing Worker (wrangler made the placeholder Worker), second run kept it (stored hash unchanged), verify before/after, URL from deploy output and from the subdomain API, bad args rejected. actionlint not run: the npm `actionlint` package has no executable and fetching another third-party package was blocked; YAML validated by Prettier only. Real Cloudflare deploy not run (no credentials).
New backlog items: TASK-0013 (admin bootstrap on staging/production when nobody knows PIN_PEPPER; affects TASK-0006).
Blockers / needs from human: only the three steps in `docs/runbook.md#first-time-setup` (open Workers & Pages once; create the custom API token with Workers Scripts:Edit, D1:Edit, Account Settings:Read for this account; add repo secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`). Nothing else. Production still needs the human's "go" in conversation before the Scrum Master tags.
Retro note: Reading wrangler's source (draft Worker on `secret put`, `secrets.required`, non-interactive fallbacks) plus a mock API let the pipeline be tested without credentials.

## Handoff — tech-lead — TASK-0001 follow-up (review + merge + first staging deploy)
Outcome: done (review pass, merged, pushed; first staging deploy green)
Changed: `main` commits `d56acfc` "Stakeholder directive: plain-language requests and decision points" (`team/PRODUCT.md`, `team/WORKING_AGREEMENT.md`) and `b7509c8` "TASK-0001: Auto-provision D1 and PIN_PEPPER in the deploy pipeline" (squash of `chore/TASK-0001-auto-provision` e7b1002). The only conflict was `team/sprints/sprint-00/log.md`, where both sides appended. All 8 handoff entries kept in order. TASK-0013 checked: no clash on main or in any branch or worktree. Branch and worktree `agent-a44b0f79e332f5cae` deleted. `main` pushed to origin. No tags created, `deploy-production` never dispatched (0 runs). Backlog notes added to TASK-0001 and TASK-0002.
Security review: (1) Pepper: generated in memory with `randomBytes(32)`, masked before use, passed to `wrangler secret put` on stdin only (not argv/env/file), and set only when the Worker provably lacks it. Ambiguous API answers fail closed without touching it, and the run log has no pepper value. (2) D1: find by exact name with pagination, create only when absent, handle a concurrent create (7502), fail on duplicate names or a pinned-id mismatch. No delete path exists. Ids are injected only into the runner's copy. (3) Production: the only triggers are a `v*.*.*` tag push or a dispatch from main. The guard requires the tag to be on `origin/main` and a successful Deploy staging run for that SHA, so a merge cannot deploy production. (4) Permissions: every workflow has `contents: read`, the guard job adds only `actions: read`, checkout uses `persist-credentials: false`, Cloudflare secrets are step-scoped (not on `npm ci`, the build or the smoke job), and actions are SHA-pinned. Minor, not filed: the smoke "no specs" warning text still mentions TASK-0003.
Tests: on `main` after a clean reinstall (`npm ci` hit a Windows ENOTEMPTY lock twice, fixed by deleting `node_modules`; 0 vulnerabilities): lint pass, typecheck pass, `npm test` 8/8 (4 files), build pass (staging build carries `secrets.required`), `npm run test:e2e` 21/21. GitHub: CI run 45613879725 success. Deploy staging run 45613879790 success: preflight OK, D1 `skillquest-staging-db` created in weur, migrations applied, PIN_PEPPER generated and verified, deploy OK, smoke 3/3. `/api/health` returns `{"status":"ok","db":"ok","version":"b7509c8"}`.
Staging URL: https://skillquest-staging.eikeli.workers.dev
New backlog items: none (TASK-0013 came in with the merge, status `new`; it must be decided before TASK-0006 is built for remote environments).
Blockers / needs from human: none. Staging is live. Production still needs the human's explicit "go" before anyone tags `vX.Y.Z`.
Retro note: The mock-API testing paid off, because the first real deploy worked on the first try. On Windows, a stale `node_modules` can block `npm ci`, so delete it first.

## Handoff — qa-engineer — TASK-0002, TASK-0003 (first staging verification)
Outcome: done (TASK-0002 and TASK-0003 set to `done`). **Verdict: GO** to promote the walking skeleton to production. The first release still needs the human's explicit "go".
Changed: new `team/test-reports/2026-11-25-sprint-00-walking-skeleton.md`; backlog TASK-0002 and TASK-0003 (notes, now done), TASK-0008 (security-header baseline note), new BUG-0002 and BUG-0003. No code changes.
Tests: against staging https://skillquest-staging.eikeli.workers.dev at `aa81b59` (health version matches): smoke 3/3 passed with `EXPECTED_VERSION=aa81b59`, and a wrong version exits 1 as it should; `npm run test:e2e` 21/21 passed, 0 failed, 0 skipped (desktop/mobile/tablet, incl. axe a11y, which found 0 serious/critical); `npm test` locally 8/8. Exploratory checks: phone viewports 375 and 412 px have no horizontal scroll and load in about 0.4 s; there are no console errors, no third-party requests and no 4xx; unknown SPA paths (incl. æøå) return index.html; unknown `/api/*` returns JSON 404 `NOT_FOUND`. No security headers are present yet (recorded on TASK-0008). Lighthouse was not run because the tool download was blocked in this environment.
New backlog items: BUG-0002 (S3: plain http:// is served without a redirect to https; becomes release-blocking once login ships), BUG-0003 (S4: no favicon, `/favicon.ico` returns HTML).
Blockers / needs from human: none for staging. Production needs the human's "go" (first release).
Retro note: The pre-built read-only harness made staging verification a 20-minute job. Lighthouse needs a sanctioned install path (a devDependency or a CI step).

## Handoff — devops-engineer — TASK-0001 (v0.1.0 production release)
Outcome: done. v0.1.0 is live in production.
Authorization: the human gave an explicit "go" to the Scrum Master on 2026-11-25. QA verdict GO (`team/test-reports/2026-11-25-sprint-00-walking-skeleton.md`).
Changed: annotated tag `v0.1.0` ("v0.1.0: walking skeleton (Sprint 0)") on `4aa5de7`, pushed (only the tag). `docs/runbook.md` has a new "Release history" table under Production. Backlog note on TASK-0001. Commit "TASK-0001: record v0.1.0 production release" on main.
Tests: Deploy staging run 45616591468 for `4aa5de7`: success (watched to the end before tagging). Deploy production run 45616955525: success. The release guard passed (tag on main, staging green). Gate lint + unit 8/8. D1 `skillquest-db` created. 1 migration applied. PIN_PEPPER generated and then verified present. Deploy OK. Smoke 3/3 passed against https://skillquest.eikeli.workers.dev. Manual check: `/api/health` returns `{"status":"ok","db":"ok","version":"4aa5de7"}`, which matches the tagged commit.
Production URL: https://skillquest.eikeli.workers.dev (version v0.1.0 = `4aa5de7`)
New backlog items: none. Production has no security headers (CSP, HSTS, X-Content-Type-Options, Referrer-Policy) and no http→https redirect. Both are already tracked as TASK-0008 and BUG-0002 and were accepted by QA for this release only.
Blockers / needs from human: none.
Retro note: The staging-SHA guard plus auto-provisioning made the first production release a single tag push. Health reports the SHA, not the semver, so the runbook table maps the two.

## Handoff — tech-lead — Sprint 01 refinement (BUG-0001, BUG-0002, TASK-0008, TASK-0013, TASK-0010, TASK-0006, ENH-0007..0013; estimate check of the draft scope)
Outcome: done
Changed: backlog: refined and set `ready`: BUG-0001 (S), BUG-0002 (S), TASK-0008 (S, retitled), TASK-0013 (M, value 3→5, retitled), TASK-0010 (S, retitled), ENH-0007 (M, value 4→5), ENH-0008 (M), ENH-0009 (M), ENH-0010 (L), ENH-0011 (M), ENH-0012 (M), ENH-0013 (S). TASK-0006 → `wontfix` (merged into TASK-0013). Estimate and dependency notes on TASK-0005, TASK-0007, ENH-0001..0006 (PBKDF2 CPU measurement plan on ENH-0002). New `docs/adr/0003-admin-bootstrap.md` (one-time setup codes). Small updates: ADR-0001 (first-admin bullet superseded), ADR-0002 (reference), `docs/architecture.md` (`/api/setup`, `admin_setup_codes`, run_worker_first for https), `docs/runbook.md` (Create the first admin), `docs/development.md`, `docs/testing.md`.
Tests: n/a (refinement, docs only). `prettier --check` on the changed docs passes. `backlog.py board` OK.
New backlog items: none.
Recommended Sprint 1 committed (20 pts): TASK-0005 3, ENH-0001 3, ENH-0002 3, BUG-0002 1, TASK-0008 1, ENH-0003 1, TASK-0013 3, ENH-0007 3, ENH-0005 1, TASK-0010 1. Stretch (7 pts): BUG-0001 1, TASK-0007 3, ENH-0004 3. Sprint 2: ENH-0006 + ENH-0009 together, ENH-0008, TASK-0007/ENH-0004 if not reached, ENH-0010, ENH-0013, ENH-0012, ENH-0011.
Blockers / needs from human: decision on the sprint goal wording (start page with an app list vs. kids able to sign in with accounts the parent made). See the Scrum Master handoff.
Retro note: Pipeline-generated secrets changed an already-ready item (TASK-0006) into an impossible one. Re-check ready items whenever a pipeline/ADR change lands.

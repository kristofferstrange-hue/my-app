# Sprint 01 — log

Goal: A kid can sign in securely on the live site, with an account the parent created, in their chosen language.
Environment notes: see team/WORKING_AGREEMENT.md "Local environment notes".

## Entries

## Handoff — developer — BUG-0001
Outcome: done
Changed: scripts/backlog.py (safe_console(): stdout/stderr reconfigure(errors="replace") at startup; write_text() helper writes UTF-8 with newline="\n" for items and plan --write reports, so no more CRLF on Windows), scripts/test_backlog.py (new), team/backlog/BUG-0001.md (status/notes), branch fix/BUG-0001-backlog-windows (not pushed or merged)
Tests: py -3 -m unittest -v scripts/test_backlog.py: 4/4 pass (they failed 4/4 before the fix). They cover set/note/show/list/board/plan/plan --write/new with PYTHONIOENCODING=cp1252 and titles with æøå and an em dash, check that a UTF-8 console still prints the arrow, and check that item and report files are LF + UTF-8. Manual check without PYTHONIOENCODING on the real Windows console: set/note/show/board/list/plan all exit 0.
New backlog items: none
Blockers / needs from human: none. For the Scrum Master: the WORKING_AGREEMENT note "Set PYTHONIOENCODING=utf-8 until BUG-0001 is fixed" can be dropped at the next retro after merge. The refined item named the branch fix/BUG-0001-backlog-encoding; I used fix/BUG-0001-backlog-windows as instructed.
Retro note: The portable repro (PYTHONIOENCODING=cp1252) made it easy to write a failing subprocess test first. Path.write_text writing CRLF on Windows was confirmed empirically before fixing.

## Handoff — tech-lead — BUG-0001
Outcome: done
Changed: main cb0f13a (squash of fix/BUG-0001-backlog-windows: scripts/backlog.py, scripts/test_backlog.py, team/backlog/BUG-0001.md, this log), plus a follow-up commit for status done and this entry. Local branch fix/BUG-0001-backlog-windows and its clean agent worktree removed (it was never pushed).
Tests: py -3 -m unittest -v scripts/test_backlog.py: 4/4 pass on main after the squash. Review: all ACs met; the only writes (dump, plan --write) go through write_text (UTF-8 + LF); safe_console runs before argparse output. Light QA (tooling): note/set/show/board run on the real Windows console WITHOUT PYTHONIOENCODING all exit 0, arrow shows as '?', item file stays LF. BUG-0001 set in-test, then done.
New backlog items: none filed. Proposed: chore "gitignore Python __pycache__/" (running the tests creates untracked scripts/__pycache__/; I deleted it by hand this time).
Blockers / needs from human: none. For the Scrum Master: the WORKING_AGREEMENT note "Set PYTHONIOENCODING=utf-8 until BUG-0001 is fixed" can be dropped at the next retro.
Retro note: The branch was checked out in an agent worktree, so I could not check it out on main. Squash-merging into the index and testing there before committing worked fine.

## Handoff — developer — TASK-0005
Outcome: done
Changed: branch `feat/TASK-0005-schema` (3 commits on dde9705, not pushed). `migrations/0002_core_schema.sql` (all 6 tables plus `admin_setup_codes` for ADR-0003, with CHECKs, cascading FKs and indexes); `src/worker/db/` (common, users, sessions, accountRequests, loginAttempts, progress, seed, index barrel, test-helpers, 7 `*.test.ts`); `scripts/seed-local.mjs`; `package.json` (`db:seed:local`); `docs/development.md` (Seed/Schema bullets only); `team/backlog/TASK-0005.md` (status/notes via CLI).
Tests: lint ok, typecheck ok, `npm test` 64/64 (56 new Workers-pool integration tests against local D1), build ok, `npm run test:e2e` 21/21 (with `E2E_PORT=5183`, so it would not reuse another developer's dev server). Manual: empty `.wrangler/state` → `db:migrate:local` creates all tables; `db:seed:local` run twice (idempotent); `db:seed:local -- --remote` refused with exit 2.
New backlog items: none filed. Proposed: (1) tech-writer: CHANGELOG line for the schema and `db:seed:local`. (2) enh: make `e2e` webServer seed the local DB (`db:seed:local`) once login e2e tests exist (ENH-0002).
Blockers / needs from human: none
Retro note: Settling the hash format and the attempt-counter API in this item makes ENH-0002/0003 easier, but they must match: verifyPin has to accept the seed's `pbkdf2-sha256$10000$<b64>$<b64>` (HMAC-SHA256(pepper, pin) → PBKDF2-SHA256, 32 bytes, standard base64).

## Handoff — developer — BUG-0002, TASK-0008
Outcome: done (both in-review; not pushed, not merged)
Changed: branch `fix/BUG-0002-https` (1fc8791): wrangler.jsonc (`assets.run_worker_first: true`, `assets.binding: "ASSETS"`), src/worker/index.ts (non-API paths via `env.ASSETS.fetch`), src/worker/middleware/https-only.ts (+ test), e2e/smoke/https-redirect.spec.ts. Branch `feat/TASK-0008-security-headers` stacked on it (748ca47 + this log): src/worker/middleware/security-headers.ts (+ test, import-meta-env.d.ts), src/worker/index.ts, e2e/fixtures.ts (auto `cspViolations` fixture), e2e/csp.spec.ts, e2e/helpers/security.ts, e2e/smoke/security-headers.spec.ts, e2e/smoke/smoke.spec.ts (TODO list), docs/architecture.md section 6 (exact header values). vite.config.ts not needed. No deploy-workflow change needed (.github does not read the assets config).
Tests: lint + prettier clean; typecheck clean; `npm test` 54/54 pass (6 files); build ok (staging build config checked: ASSETS binding, run_worker_first true, ENVIRONMENT staging); `npm run test:e2e` against vite dev: 27 pass, 9 skip (http redirect smoke and CSP-violation probe skip on local dev by design); CI mode (`CI=1`, vite preview of the build, full CSP): 30 pass, 6 skip (http redirect smoke skips on local targets). The https redirect smoke has only run as "skipped" locally; it first really runs in the staging deploy smoke.
New backlog items: none
Blockers / needs from human: none
Retro note: Vitest runs with import.meta.env.DEV=true, so the CSP default is read per request and the tests stub it with vi.stubEnv; worth knowing for any other dev-only switch.

## Handoff — developer — ENH-0001
Outcome: done
Changed: branch feat/ENH-0001-i18n (not pushed or merged). New: src/shared/i18n/locales.ts (+test), src/shared/errors.ts, src/client/i18n/{index,resources,apps,errors,parity}.ts (+tests), src/client/i18n/i18next.d.ts, src/client/i18n/{en,nb}/common.json, src/client/components/{LanguageSwitcher,ErrorMessage}.tsx, e2e/i18n.spec.ts. Changed: src/client/{App,main}.tsx, App.test.tsx, styles.css, package.json/package-lock.json (i18next ^27.2.9, react-i18next ^18.0.3). Removed: src/client/messages.ts. Backlog: ENH-0001 in-review + note.
Tests: lint green, typecheck green, build green (JS 280 kB / 88 kB gzip). npm test 73/73 pass (10 files), including the release-blocking parity test src/client/i18n/catalogs.test.ts (checked by hand that it fails naming the key: `common: "hello.title" is missing in nb`, `common: "language.label" is empty in nb`). E2E_PORT=5185 npm run test:e2e 45/45 pass (desktop, mobile, tablet), incl. 8 new i18n specs x3 projects: nb-NO browser -> Norwegian, switch without reload + <html lang> + lang cookie, cookie wins over browser, de-DE -> English, axe scan of the nb page.
New backlog items: none
Blockers / needs from human: none. Optional: if a Norwegian-speaking adult has a minute, ask them to read the Norwegian texts (8 short lines) and say if any sound odd for a 10-14 year old.
Retro note: Gluing the parity test to the files on disk (import.meta.glob) instead of to a hand-kept list means new namespaces and app catalogs are covered automatically.

## Handoff — tech-lead — TASK-0005, BUG-0002, TASK-0008, ENH-0001
Outcome: done (all four reviewed, squash-merged, verified on staging, status done)
Changed: main f29da09 (TASK-0005), 7053318 (BUG-0002), 2b74fe0 (TASK-0008, plus a review fix in e2e/helpers/security.ts: isViteDevServer assumed port 5173 and failed 9 dev-mode e2e tests under E2E_PORT=5184; it now follows playwright.config.ts), d9c2d32 (ENH-0001), plus backlog/status commits f650531 and 345a745 and this entry. All developer log entries kept. Notes: ENH-0002 (locked PIN hash format plus verifyPin rules, db:seed:local in the Playwright webServer, use ApiErrorCode from src/shared/errors.ts and add HTTPS_REQUIRED) and ENH-0003 (locked recordFailure/lockedUntil/clearAttempts API and semantics). docs/development.md edit by the developer accepted (correct). Branches feat/TASK-0005-schema, fix/BUG-0002-https, feat/TASK-0008-security-headers, feat/ENH-0001-i18n and the 3 merged worktree-agent-* branches deleted; the 3 agent worktrees (all unlocked and clean) removed.
Tests: final main: lint ok, typecheck ok, unit 175/175, build ok, e2e dev (E2E_PORT=5184) 51 passed / 9 skipped, e2e CI mode (vite preview, full CSP) 54 passed / 6 skipped, npm audit --omit=dev 0. Staging: Deploy staging runs 45703376753, 45714647206 and 45766982326 all green; migration 0002_core_schema applied on the staging D1; https-redirect and security-headers smokes ran for real (7/7). Manual curl: http GET 301 keeps path and query, http POST 403, every header present, SPA fallback 200, /api no-store, /api/health ok (version 345a745). Chromium nb-NO shows Norwegian (html lang=nb), en-US shows English, 0 CSP violations.
New backlog items: none filed. Proposed: (1) tech-writer: CHANGELOG lines for the schema and db:seed:local, the https redirect and security headers, and en/nb language support; (2) chore: smoke check "no third-party requests while loading /" (open TODO in e2e/smoke/smoke.spec.ts); (3) chore: smoke check that the login page renders in en and nb once ENH-0002 lands; (4) chore: gitignore scripts/__pycache__/ (carried over from BUG-0001).
Blockers / needs from human: none
Retro note: Running e2e on a non-default port (E2E_PORT) exposed a port-based dev-server check that the developer's default-port run could not catch. Stacked branches squash cleanly when you take the later branch's version of shared files.

## Handoff — tech-writer — BUG-0001, TASK-0005, BUG-0002, TASK-0008, ENH-0001
Outcome: done
Changed: main, commit "Docs: Sprint 01 changelog, i18n guide, user guide language section". Files: CHANGELOG.md ([Unreleased]: Added TASK-0005 and ENH-0001, Fixed BUG-0001, Security BUG-0002 and TASK-0008); docs/development.md (new "Translations (i18n)" section: file map, add a key, add a core namespace, add an API error code, learning-app catalogs, the parity test and how to run it alone; Windows backlog troubleshooting line updated for BUG-0001); CONTRIBUTING.md (translations section matches the code: only `common` exists today, resources.ts registration, placeholder and error-code checks, link to development.md; Windows setup no longer requires PYTHONIOENCODING); docs/user-guide.md (language section rewritten for the real switcher: browser language detection, top-right English / Norsk (bokmål) buttons, instant switch, remembered for one year on the device; Settings part kept with a TODO for ENH-0005; TODO added to Sign in for ENH-0002; status note changed from stub to draft); team/WORKING_AGREEMENT.md (PYTHONIOENCODING line removed, approved by the Scrum Master).
Tests: docs only. Facts checked against src/shared/i18n/locales.ts, src/client/i18n/*, src/client/components/LanguageSwitcher.tsx, styles.css, src/worker/index.ts and middleware, package.json. prettier --check on the changed files passes (*.md is prettier-ignored anyway). No src/, e2e/ or .github/ edits.
New backlog items: none filed. Proposed: (1) docs: add `docs/user-guide.nb.md` once the sign-in page (ENH-0002) has its Norwegian text, as the user guide promises; (2) docs: architecture.md section 5 lists `auth` and `admin` namespaces as if they exist; mark them as planned (tech-lead owns the file).
Blockers / needs from human: none
Retro note: The tech-lead's handoff listing the exact CHANGELOG lines needed, plus the code comments in resources.ts and catalogs.test.ts, made the docs fast to verify.

## Handoff — devops-engineer — ENH-0002 (CI prerequisite)
Outcome: done
Changed: branch `chore/ENH-0002-ci-devvars` (from origin/main), `.github/workflows/ci.yml`: the e2e job runs `node scripts/ensure-dev-vars.mjs` before `npm run build`. Permissions and the other jobs are unchanged.
Tests: `npm run lint` passes. Root cause confirmed locally: the Cloudflare Vite plugin copies `.dev.vars` into `dist/skillquest_local/` at build time, and `vite preview` reads it from there. The seed script creates `.dev.vars` only after the build, so the preview Worker had no pepper. On an export of `feat/ENH-0002-login` I ran the CI job order with `CI=true`. Old order (no `.dev.vars` before the build): desktop project failing, with 20 HTTP 500s. New order: `npm run test:e2e` gives 117 passed, 6 skipped, 0 failed. The webServer runs `db:migrate:local && db:seed:local` before `vite preview` without problems. `act` is not installed, so the GitHub run itself was not done.
Safety: the example pepper ends up only in `dist/skillquest_local/.dev.vars` (the Worker dir, not `dist/client` assets) and in no JS bundle. The e2e job uploads only `playwright-report/`, not dist. `_deploy.yml` never runs ensure-dev-vars or the seed. Its fresh checkout has no `.dev.vars`, and a `CLOUDFLARE_ENV=staging` build gave no `.dev.vars` in dist. `wrangler deploy` does not upload `.dev.vars` anyway, and staging/prod peppers come from `cf-deploy.mjs pepper`.
New backlog items: none
Blockers / needs from human: none. The tech-lead merges this before ENH-0002.
Retro note: The plugin copying `.dev.vars` at build time (not at preview time) is easy to miss. A comment in ci.yml now explains why the order matters.

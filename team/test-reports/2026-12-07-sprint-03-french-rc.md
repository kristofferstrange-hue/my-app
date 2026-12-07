# Test report: French (ENH-0036, ENH-0041), CI items and release candidate v0.9.0, sprint 03

| | |
|---|---|
| Date | 2026-12-07 21:20 |
| Tester | qa-engineer |
| Environment | staging https://skillquest-staging.eikeli.workers.dev through CI only (the sandbox proxy refuses the host; no staging test accounts, TASK-0028). Hands-on checks and the RC regression ran on a local `CI=1` build of main (`vite preview`, `E2E_PORT=4423`, `CLOUDFLARE_DEV_REGISTRY_PATH=/tmp/cf-reg-4423`, Chromium 1243 linked as 1255 through `PLAYWRIGHT_BROWSERS_PATH`, `--trace off`) |
| Commit | **`3c370a4`** (`3c370a4a457d03b40c9f24bc27606b62d03735e9`) on main. Contains everything since v0.7.0 (ENH-0015, ENH-0008, BUG-0014, ENH-0035, ENH-0018, migrations 0004 + 0005) plus French, TASK-0045, BUG-0020, TASK-0047 |
| Items under test | ENH-0036, ENH-0041, TASK-0045, BUG-0020, TASK-0047 (verification); whole app (RC regression) |
| **Verdict** | **GO** for production **v0.9.0 at `3c370a4`** (policy B: 0 open S1/S2). All 5 items `done` (TASK-0045 production smoke AC stays open until the release run) |

## Summary
French works end to end. A French kid plays Tell the time and Math in French. After every wrong answer,
the answer, "La bonne réponse est" and the explanation match the clock. QA checked this against its own
French table on 40 screens at levels 2 to 5. Français is offered in the sign-in switcher, in Settings and
in the admin form. English and Norwegian do not change. Migration 0005 was rehearsed on a local D1 that
held real play data. All 8 tables were identical afterwards, the foreign key check was empty, and the
signed-in kids stayed signed in. Staging applied 0005 once. Main CI on `3c370a4` is fully green with 0
flaky, and the full local RC run had 1 known sandbox-only flake. Nothing blocks the release.

**Note:** main has since moved to `1d442ec` (ENH-0038 multiplication/division, BUG-0018). That commit is
**not** verified here. Tag v0.9.0 on `3c370a4`, not on main HEAD.

## Automated results
| Suite | Command / run | Passed | Failed | Skipped | Duration |
|---|---|---|---|---|---|
| Lint, typecheck, unit (vitest + scripts), build, audit | main CI 47871269585 (`3c370a4`), job 146811158331 | green | 0 | 0 | 2.7 min |
| E2E full, CI (Linux) | main CI 47871269585, E2E job 146811157735 | 450 | 0 (0 flaky) | 9 | 7.7 min |
| Staging deploy + smoke | Deploy staging 47871269603 (`3c370a4`): deploy job 146813864406 + smoke job 146815857849 in `mcr.microsoft.com/playwright:v1.65.1-noble` | 11 | 0 | 0 | 6.2 s |
| Staging migration 0005 | Deploy staging 47863030416 (`933780f`), job 146782483755: "Migrations to be applied: 0005_language_fr.sql … ✅", 37 commands. Later deploys (47865605151, 47871269603): "No migrations to apply" | applied once | | | |
| **E2E full, local RC regression** | `CI=1 E2E_PORT=4423 CLOUDFLARE_DEV_REGISTRY_PATH=/tmp/cf-reg-4423 PLAYWRIGHT_BROWSERS_PATH=<symlinks> npx playwright test --project=desktop-chromium --project=mobile-chromium --project=tablet-chromium --trace off` | 449 | 0 (+1 flaky) | 9 | 7.8 min |
| QA probe: migration rehearsal (2 temporary specs + SQL, removed) | phase A on a DB at 0004 → `npm run db:migrate:local` (0005) → phase B, `--project=desktop-chromium --no-deps --retries=0` | 2 | 0 | 0 | 1 min |
| QA probe: French (temporary spec, removed) | `… npx playwright test e2e/qa-probe-fr.spec.ts --project=desktop-chromium --no-deps --retries=0 --workers=2 --trace off` | 8 | 0 | 0 | 1.6 min |

Local flaky: `layout.spec.ts:144` kid pages (nb), desktop. `h1` boundingBox was null right after navigation, and the test passed on retry. This is the known sandbox-only flake (TASK-0048) and was not seen in CI.
BUG-0020's perfect-round test failed 5 of 6 times in the sandbox before the fix. It now passed 6 of 6 on the first try.

## Acceptance verification
| Item | Criterion | Result | Evidence / note |
|---|---|---|---|
| ENH-0036 | Français offered in the switcher, Settings, sign-in; account-request form | PASS | Sign-in switcher buttons are English / Norsk (bokmål) / Français. Settings has 3 radios. The account-request form does not exist yet (ENH-0006), and its table already accepts `fr` |
| ENH-0036 | Every UI string in French; stored on the account; `lang` cookie; browser fr-* | PASS | A browser set to `fr-FR` gets a French sign-in page. The `lang` cookie (`fr`) survives a reload. Keyboard Tab+Enter on the switcher works. Choosing Français in Settings stores `users.language='fr'` (`/api/me`), and the language is applied again after a reload. Sign-in, home, settings, admin, rewards, both games, Otto and the result screen are in French. A scan of the visible text found no raw keys, `{{ }}` or mojibake |
| ENH-0036 | Admin can choose French (create, edit) | PASS | The New user form offers Français. A create with `fr` returns 201. Editing `mig-nb` to `fr` returns 200. The edit dialog is covered by admin-users.spec in CI |
| ENH-0036 | Migration: no row lost | PASS | **Rehearsal:** a local D1 at 0001/0002/0004 got real data through the app: 2 kids signed in and played Math and Tell the time (4 progress, 4 results, 2 user_rewards rows), 1 idle kid, a wrong-PIN login, and 2 account_requests (SQL). There were 2 live sessions. Then `wrangler d1 migrations apply` ran 0005. All 8 tables (users, account_requests, sessions, app_progress, app_results, user_rewards, login_attempts, admin_setup_codes) were **identical** in a sorted JSON dump before and after. `PRAGMA foreign_key_check` was empty, no `_m0005_*` table was left, all indexes were present and `d1_migrations` lists 0005. The CHECK now rejects `'xx'`. **The kids stayed signed in:** their saved session cookies still got 200 on `/api/me`, with the same user, progress and rewards JSON. One kid then switched to French and played both games. Staging applied 0005 exactly once (see above) and smoke was green afterwards |
| ENH-0036 | 320 px with 200% text in fr | PASS | `scrollWidth` was 320 of 320 on home, the tell-time level 5 question, explanation and result, the math question, explanation and result, rewards, settings and admin. french.spec 320 px passed in 3 projects |
| ENH-0036 | Parity en/nb/fr | PASS | i18n parity test green in CI 47871269585 |
| ENH-0041 | French rule for all levels; answer, "bonne réponse" and explanation use it | PASS | QA wrote its own French table from the AC, not from `wording.ts`. It matched all 40 wrong-answer screens at levels 2 to 5, e.g. 12:00 *douze heures*, 12:15 *douze heures et quart*, 12:31 *une heure moins vingt-neuf*, 2:33 *trois heures moins vingt-sept*, 9:46 *dix heures moins quatorze*, 6:45 *sept heures moins le quart*, 1:20 *une heure vingt*. On each screen the button, the feedback (`Pas tout à fait. La bonne réponse est : …`) and the rule sentence (`… On dit <time>.`) were the same. 720-minute uniqueness is in the unit tests (CI) |
| ENH-0041 | Explanation names the hands | PASS | "La petite aiguille montre l’heure … La grande aiguille montre les minutes". The hour-hand position matches the clock ("plus près du 4" at 3:35, "à mi-chemin" at :30). Minutes after the half count to the next hour ("Il manque encore 14 minutes …") |
| ENH-0041 | Longest French wording fits 375 px; parity tell-time + math | PASS | Fit list in layout/tell-time specs, CI green; parity green |
| ENH-0041 | Math in French | PASS | "Pars de 3 et avance de 3 : 4, 5, 6." and similar, and the result screen is French. en and nb kids played both games with no French text anywhere (probe) |
| TASK-0045 | Smoke job in pinned Playwright image, no apt | PASS | The job log shows `docker pull mcr.microsoft.com/playwright:v1.65.1-noble` and 0 apt or `playwright install` lines. Smoke passed 11/11 in about 1 min on 4 staging runs (47865605151, 47869854747, 47870146762, 47871269603). Timeout is 15 min. `scripts/playwright-image.test.mjs` is in `npm test` |
| TASK-0045 | Re-run smoke without redeploy; runbook line | PASS | Deploy and smoke are separate jobs, and smoke uses the deploy job's outputs. `docs/runbook.md` has "Re-run only the smoke tests" |
| TASK-0045 | One staging and one production run green | PARTIAL (open) | Staging is proven (47865605151). **The production smoke run stays open until the v0.9.0 release run.** The item is `done` with this AC noted |
| BUG-0020 | Perfect-round axe test stable | PASS | Main CI 47871269585 passed all 6 variants (en+nb × 3 projects) first time. Locally 6/6, where it failed 5 of 6 before |
| TASK-0047 | rewards.spec uses seedLearner | PASS | Code checked. rewards.spec passed first time in 3 of 3 projects in CI and in 3 of 3 locally |

## Exploratory testing
- Charters: a migration with live sessions, play data and rewards, plus kids who stay signed in through the deploy; a French kid at every tell-time level; 12 o'clock and the half-hour edges; switching language by mouse, keyboard and browser locale; an admin working in French; 320 px with 200% text in French; checking en and nb for French leaking in.
- Observations:
  - Before 0005, the new code answers **500 INTERNAL** to a `language: 'fr'` create, because the old CHECK refuses it. This is harmless because `_deploy.yml` applies migrations before it deploys the Worker. The opposite order (old Worker on the new schema) is also safe. Do not deploy the Worker by hand before migrating.
  - The staging smoke suite checks the sign-in page in en and nb only. Filed TASK-0049 to add fr.
  - French text in the screens QA saw looked natural: elision, NBSP/NNBSP before `:`/`!`, *et demie*, *moins le quart*. The wording check itself stays with TASK-0046.
  - During review the tech lead noted that inner sections at 320 px/200% in fr slightly overflow their padding. QA saw no sideways scroll on any page, and nothing visibly clipped in the probe, so nothing was filed.

## Non-functional
| Check | Tool | Result |
|---|---|---|
| Accessibility | axe on French sign-in, French admin and French rewards at 320/200% (probe), plus the a11y specs in CI | No violations |
| Performance | not measured | Lighthouse not run (TASK-0027) |
| Security headers / HTTPS | staging smoke 47871269603 (https redirect, headers, CSRF 403, 401) | pass |

## Findings filed
| ID | Type | Severity/Value | Title |
|---|---|---|---|
| TASK-0049 | task | v2 | Smoke: check the sign-in page renders in French (lang=fr cookie, html lang=fr), like en/nb |

## Release recommendation (policy B)
**GO for production v0.9.0 at `3c370a4` (`3c370a4a457d03b40c9f24bc27606b62d03735e9`).** `backlog.py list --status open`
has 0 S1/S2. Main CI on this SHA is green (450 e2e, 0 flaky), and the staging deploy and smoke are green.
The release applies migrations **0004 and 0005** to production, because production is still v0.7.0.
**Before the tag push, note the UTC time for D1 Time Travel** (runbook). Then link the production smoke
run on TASK-0045. Do **not** tag main HEAD `1d442ec`: ENH-0038 and BUG-0018 have not been tested by QA.

## Risks / not tested
- Production has never run 0004 and 0005. The rehearsal was local plus staging (staging's data is small and has no QA accounts). Time Travel is the rollback.
- Signed-in flows on staging and production (TASK-0028). Lighthouse (TASK-0027). WebKit/Safari.
- French wording quality (TASK-0046, checked by the contact on production after release, as the stakeholder decided).

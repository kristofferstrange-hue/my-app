# Test report — kids' home page, per-user language, admin recovery codes, docs — sprint 01

| | |
|---|---|
| Date | 2026-11-27 18:50–19:20 UTC |
| Tester | qa-engineer |
| Environment | staging — https://skillquest-staging.eikeli.workers.dev (`/api/health` version `2fc2e56` at start, `3c25c63` after an automatic redeploy mid-run); local dev (`vite dev`, seeded local D1) for signed-in flows; production read-only smoke — https://skillquest.eikeli.workers.dev (`/api/health` version `fc33f8b`) |
| Commit | `3c25c63` on `main`. `git diff 1d7e37f 3c25c63` changes only `team/`, so staging and local ran the same app code |
| Items under test | ENH-0004, ENH-0005, TASK-0010, TASK-0029, TASK-0030, TASK-0022 |
| **Verdict** | **GO** (no open S1/S2. TASK-0010 fails one docs criterion and goes back to in-progress. The proposed findings are S3/S4) |

## Summary
The kids' home page and the per-user language setting work. A stored language wins over the
browser language and the `lang` cookie in both directions, and `PATCH /api/me` refuses every
value except `en`/`nb`. The empty state, the error state with "Try again", the admin-only
link, phone and tablet layout, keyboard use and axe are all clean. The recovery-code logic passes
all its integration and e2e tests locally. The staging run `46051166702` of `admin-access.yml`
succeeded, produced the artifact and leaked no code into its log.

**TASK-0010 fails acceptance criterion 6.** `docs/runbook.md` still says there is no recovery
path, and step 1 of the PIN_PEPPER rotation still needs a signed-in admin, so the item goes back
to `in-progress`. The three docs items pass.

**Limitation.** The permission system denied reading the staging QA PINs in `.env`, so I verified
every signed-in flow on local dev with throwaway accounts, not on staging. Staging got only
signed-out checks. The code is identical (see Commit), but the signed-in criteria are not
staging-verified.

## Automated results
| Suite | Command | Passed | Failed | Skipped | Duration |
|---|---|---|---|---|---|
| Unit + component + integration (local `3c25c63`) | `NODE_OPTIONS=--use-system-ca npm test` (vitest part) | 599 (42 files) | 0 | 0 | ~3 min |
| Script tests | same command (`npm run test:scripts` part) | 40 | 0 | 0 | incl. above |
| E2E local (3 projects, webServer, seeded local D1) | `E2E_PORT=5391 npx playwright test e2e/home.spec.ts e2e/language.spec.ts e2e/setup.spec.ts e2e/a11y.spec.ts e2e/i18n.spec.ts --project=desktop-chromium --project=mobile-chromium --project=tablet-chromium` | 113 | 0 (0 flaky) | 10 | 4.5 min |
| Smoke staging, run 1 | `BASE_URL=https://skillquest-staging.eikeli.workers.dev EXPECTED_VERSION=2fc2e56 npm run test:smoke` | 10 | 1 | 0 | 2.3 min |
| Smoke staging, run 2 | same with `EXPECTED_VERSION=3c25c63` | 11 | 0 | 0 | 16 s |
| Smoke production (read-only) | `BASE_URL=https://skillquest.eikeli.workers.dev E2E_ENV=production EXPECTED_VERSION=fc33f8b npm run test:smoke` | 11 | 0 | 0 | 54 s |

Staging smoke run 1 failed only on the version check. While it ran, staging redeployed from
`2fc2e56` to `3c25c63`, a backlog-only commit. Run 2, pinned to the new version, passed 11/11.
This was not a product failure.

The full e2e suite (`auth`, `admin-users`, `apps`, `routing`, `lockout`, `csp`) was not re-run in
this batch. The tech-lead ran all of it on the combined tree: 250 passed, 0 failed, 1 flaky
(BUG-0004 window).

## Acceptance verification
| Item | Criterion | Result | Evidence / note |
|---|---|---|---|
| ENH-0004 | AC1 greeting + card per app (title, description, icon, level/XP or "New!") | Pass (cards at component level only) | Local: "Hello, admin!" / "Hei, qa-…!" and "No games yet" / "Ingen spill ennå". No app is installed (`APPS = []`), so the card contents are covered only by `HomePage.test.tsx` with the fixture app |
| ENH-0004 | AC2 tap card opens `/apps/<id>`, `exit` returns with updated progress | Pass (component level only) | `HomePage.test.tsx` / `AppHost.test.tsx`. Not testable end to end until ENH-0010 |
| ENH-0004 | AC3 admin link for admins only | Pass | Local: admin 1 link, kid 0. e2e `home.spec` |
| ENH-0004 | AC4 375 px / tablet readable, targets ≥ 44 px, no horizontal scroll | Pass | Local at 320×568, 375×667 and 768×1024 with a 20-character username: no overflow, no target under 44 px. e2e 3 projects |
| ENH-0004 | AC5 nb all Norwegian | Pass | Local nb home: all strings Norwegian (the "English" button is the language name, on purpose) |
| ENH-0004 | AC6 `GET /api/apps` fails → translated error + "Try again" | Pass | Local, 500 injected: "Oi! Vi fikk ikke lastet spillene dine." + "Prøv igjen". Pressing it reloads. Staging signed out: `GET /api/apps` 401 `AUTH_REQUIRED` |
| ENH-0005 | AC1 Settings → Norsk switches at once, `PATCH /api/me` stores nb | Pass | Local: PATCH 200 `language:"nb"`, `<html lang="nb">`, "Lagret. SkillQuest er nå på norsk (bokmål).", `lang` cookie nb |
| ENH-0005 | AC2 stored language wins on another browser | Pass | Local: stored en + nb-NO browser + `lang=nb` cookie → en, also after reload (closes the QA notes of 2026-11-26/27). Stored nb + en-US + `lang=en` → nb |
| ENH-0005 | AC3 `PATCH /api/me` with a language not in `en\|nb` → 400 `VALIDATION` | Pass | Local: `NB`, `no`, `nn`, `æøå`, `123`, `null`, `{}` and a 5000-character string all give 400 `VALIDATION {fields:[language]}`. `text/plain` gives 403. `role:"admin"` is ignored. Staging: signed out 401, foreign Origin 403 |
| ENH-0005 | AC4 game in progress switches language | Pass (component level only) | `AppHost.test.tsx` with the fixture app. No real game yet |
| TASK-0010 | AC1 workflow generates and delivers the code (masked, summary, 1-day artifact) | Pass for staging (read-only); production not run | Run `46051166702`: `workflow_dispatch` on `main` @ `2fc2e56`, conclusion success. Cloudflare secrets are step-scoped and shown as `***`. No match for `XXXX-XXXX-XXXX` or the 12-character Crockford pattern anywhere in the 287-line log. The step prints "…It is in the job summary and the 'admin-setup-code' artifact, not in this log." Artifact `admin-setup-code`, 394 B, expires 2026-11-28T18:40Z. I did not download the artifact or open the job summary (the code is reserved for the stakeholder). Static workflow checks: `scripts/admin-code.test.mjs` |
| TASK-0010 | AC2 recovery for an existing admin: hash replaced, all sessions deleted, lock cleared, code deleted, signed in | Pass (local only) | `src/worker/routes/setup.test.ts` (vitest green). e2e `setup.spec` "I forgot my PIN" on 3 projects: the other device gets 401, the old PIN fails, the new PIN works, the code is used up |
| TASK-0010 | AC3 free username → new admin | Pass (local only) | e2e `setup.spec` "a free username becomes a new admin" + integration |
| TASK-0010 | AC4 learner username → 400 `SETUP_INVALID`, learner unchanged | Pass (local only) | e2e `setup.spec` "a kid's username is refused and the kid is unchanged" + integration |
| TASK-0010 | AC5 bootstrap code never resets an admin | Pass (local only) | e2e `setup.spec` "a bootstrap code does nothing while an admin exists" + integration |
| TASK-0010 | AC6 runbook "Reset a forgotten admin PIN" and "Rotate PIN_PEPPER" use this flow | **Fail** | `docs/runbook.md`: rotation step 1 still says "Make sure an admin is **signed in**". After the rotation steps and in "Reset a forgotten PIN": "there is no designed recovery path yet (see TASK-0010)". "Limits" still calls recovery "planned". "Parent: create the grown-up account" step 5 says "Create account", but the button is now "Save and sign in" / "Lagre og logg inn" |
| TASK-0029 | admin guide / architecture / testing / changelog | Pass | Admin guide steps and messages match `src/client/i18n/en/admin.json`. Architecture sections 2, 5 and 8 and testing.md are checked. The CHANGELOG line comes with v0.3.0 |
| TASK-0030 | "How to add a learning app" + architecture + Zod/React Router notes | Pass | Checked against `src/apps/types.ts`, `check.ts` (kebab-case 2–40), `src/shared/zod.ts` and the `demo-counter` fixture |
| TASK-0022 | user guide + docs index point to the parent `/setup` steps | Pass | Both links resolve to `runbook.md#parent-create-the-grown-up-account` |

## Exploratory testing
- **Charters covered:** stored language versus browser and cookie (both directions, reload);
  `PATCH /api/me` input abuse (case, aliases `no`/`nn`, unicode æøå, types, empty, oversized,
  extra `role` key, non-JSON); home page at 320/375/768 px with a 20-character username; touch
  targets; keyboard Tab order on `/settings`; the `/api/apps` failure state and recovery;
  signed-out redirects on staging (`/`, `/settings`, `/apps/*` → `/login`); `/setup` recovery
  text in en and nb on staging at 375 px; one wrong setup code on staging
  (`SETUP_INVALID`, no lock risk); relative links and anchors in 8 docs files.
- **Observations:**
  - `/settings` has "Back to the start page" / "Tilbake til startsiden", but `/admin` has "Back to
    the home page". This is the existing BUG-0008 (S4). I added a note there.
  - Several docs are stale after ENH-0004/ENH-0005: the user-guide section "Change the language"
    still says "The app uses the language of your browser" and has a TODO for Settings; the
    architecture section 5 says user language is "planned, ENH-0005" and lacks the `home` and
    `settings` namespaces; the CHANGELOG `[Unreleased]` is empty although ENH-0004 and ENH-0005
    are done. These docs fall outside the six items' criteria, so they are proposed as a finding
    (below).
  - The runbook "Reset a forgotten PIN" still says "*Planned (ENH-0008); the admin console is not
    built yet.*", and "Login is rate-limited" step 2 still says the console "comes with ENH-0007
    and ENH-0008". This was already noted on TASK-0029 earlier and is still open.

## Non-functional
| Check | Tool | Result |
|---|---|---|
| Accessibility | axe (wcag2a/2aa) via `@axe-core/playwright` | 0 violations: staging `/setup` en + nb at 375 px; local home (kid and admin, 320/375/768) and `/settings` before and after switching to nb. e2e `a11y.spec` green |
| Performance | Lighthouse | Not run (no Lighthouse in the toolchain yet, TASK-0027) |
| Security headers / HTTPS | `curl -I`, smoke `security-headers` + `https-redirect` | Staging and production: CSP (`default-src 'self'`, `frame-ancestors 'none'`), HSTS 1 year, nosniff, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, Permissions-Policy; http → 301 https. Staging CSRF: PATCH `/api/me` with a foreign Origin → 403 |
| Broken links | script over docs/*.md + CHANGELOG (relative files and heading anchors) | 0 broken |

## Findings filed
None filed by me: in this batch only the tech-lead files backlog items. Proposed:

| ID | Type | Severity/Value | Title |
|---|---|---|---|
| (to file) | bug | S3, component docs | User guide and architecture still describe the old language rule (browser language), and Settings is a TODO, after ENH-0005; CHANGELOG [Unreleased] misses ENH-0004 and ENH-0005 |
| (to file) | bug | S3, component docs | Runbook still says the admin console is "not built yet" ("Reset a forgotten PIN" header, "Login is rate-limited" step 2) |
| TASK-0010 | note | — | AC6 runbook failure recorded on the item (not a new bug) |
| BUG-0008 | note | S4 | `/settings` "Back to the start page" added as a second occurrence |

## Risks / not tested
- **Signed-in flows on staging** (ENH-0004, ENH-0005, TASK-0010 redeem) were verified only on
  local dev, because the permission system denied reading `.env`. Re-check them on staging once
  the QA accounts are available to agents (TASK-0028).
- **Recovery redeem on staging** was not done. The code from run `46051166702` is reserved for the
  stakeholder (ENH-0025/TASK-0034). The job summary content was not opened.
- **`admin-access.yml` on production** has never run. The first run needs the human's "go".
- **App cards, open/exit and a game switching language** are tested only at component level
  until a real app is installed (ENH-0010).
- **Lighthouse performance** was not measured.
- Throwaway users `qa-kid-*` and `qa-wwwwwwwwwwww*` exist only in the local D1. Nothing was
  created on staging or production.

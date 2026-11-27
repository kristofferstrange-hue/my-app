# Test report — admin console, learning-app plug-ins, admin docs — sprint 01

| | |
|---|---|
| Date | 2026-11-27 07:50–08:20 UTC |
| Tester | qa-engineer |
| Environment | staging — https://skillquest-staging.eikeli.workers.dev (`/api/health` version `fc33f8b`); production smoke only — https://skillquest.eikeli.workers.dev (`/api/health` version `cc7806d` = tag `v0.2.0`) |
| Commit | `fc33f8b` on `main`, deployed on staging (contains ENH-0007 and TASK-0007 from `1b42559`) |
| Items under test | ENH-0007, TASK-0007, TASK-0020, TASK-0013 (runbook criterion only) |
| **Verdict** | **GO** (no open S1/S2; new findings are S3/S4) |

## Summary
The admin console works on staging. The staging kid account `qa-learner` was created through
the console, and it signs in with the form in en and nb. Admin authorization holds: a kid gets
403, a signed-out visitor gets 401, and no response contains a PIN or a hash. The PIN rules,
the 409 for taken usernames, translations, keyboard use, phone and tablet layout, axe and CSP
are all clean. The learning-app host gives `401` signed out and `404 APP_NOT_FOUND` for every
unknown id. The test-only fixture app is not exposed. The "We couldn't find that game." page and
its link home work in en and nb. The TASK-0020 admin guide matches the code, and the TASK-0013
runbook section is rewritten.

All four items pass and are set to `done`. Three new findings: two S3 layout problems at 200%
text size (BUG-0006, BUG-0007) and one S4 wording mismatch (BUG-0008). **GO** for production.
The production smoke for v0.2.0 passes 11/11.

## Automated results
| Suite | Command | Passed | Failed | Skipped | Duration |
|---|---|---|---|---|---|
| Unit + component + integration + script tests (local `fc33f8b`, after a clean `npm ci`) | `NODE_OPTIONS=--use-system-ca npm test` | 526 vitest (37 files) + 27 script tests | 0 | 0 | ~2 min |
| E2E against staging (3 projects) | `BASE_URL=https://skillquest-staging.eikeli.workers.dev E2E_ENV=staging EXPECTED_VERSION=fc33f8b E2E_ADMIN_USERNAME=… E2E_ADMIN_PIN=… E2E_LEARNER_USERNAME=… E2E_LEARNER_PIN=… NODE_OPTIONS=--use-system-ca npx playwright test --project=desktop-chromium --project=mobile-chromium --project=tablet-chromium` (= `npm run test:e2e`; credentials from `.env`, never printed) | 192 | 0 | 21 | 2.8 min |
| Smoke against staging | `BASE_URL=https://skillquest-staging.eikeli.workers.dev E2E_ENV=staging EXPECTED_VERSION=fc33f8b NODE_OPTIONS=--use-system-ca npm run test:smoke` | 11 | 0 | 0 | 18.7 s |
| **Smoke against production (post-release check v0.2.0, read-only)** | `BASE_URL=https://skillquest.eikeli.workers.dev E2E_ENV=production EXPECTED_VERSION=cc7806d NODE_OPTIONS=--use-system-ca npm run test:smoke` | 11 | 0 | 0 | 26.7 s |
| Staging API probe (Playwright `request`, scratch script, not committed) | authz matrix, validation, 409, app ids, CSRF | 80 checks, all as expected (see note) | 0 | 0 | ~20 s |
| Staging UI probe (Playwright + axe, scratch script, not committed) | kid sign-in, redirects, not-found page, en/nb, 375/820/1280 px, keyboard, offline/500/slow network, 200% text | see below | 2 findings | | ~3 min |

E2E: there were no retries (the `retries: 2` in `admin-users.spec.ts` was not needed). The
21 skips are by design on a remote target. They are the lockout spec (6), wrong setup codes (6),
the setup redeem and admin-present specs (3+3), and the nb run of "wrong PIN" (3, one wrong PIN
per project for the shared learner). Now that `qa-learner` exists, the signed-in specs that
skipped on 2026-11-26 all ran against staging.

API probe note: the first run reported 17 "fails". All of them were a fault in the script: its
leak regex matched the field name `"pin"` in `details.fields`. Every status and code was as
expected. Two results were as designed, not defects. `GET /API/ADMIN/USERS` (upper case) gives
the SPA `index.html` (200, no data). A padded username `" qa-admin "` gives 400 `VALIDATION`,
not 409 (usernames are not trimmed).

Unit note: the first local `npm test` failed 4 dom test files with "Failed to resolve import
react-router". The cause was a stale local `node_modules` that predates the TASK-0007
dependency, not a product defect. After `rm -rf node_modules && npm ci`, everything passes (table above).

## Acceptance verification
| Item | Criterion | Result | Evidence / note |
|---|---|---|---|
| ENH-0007 | Admin sees the "Admin" link, a learner does not | PASS | UI probe, en/nb: kid home has 0 "Admin" links; admin home has the link (≥ 44 px) |
| ENH-0007 | All users sorted, role/language/created formatted; API returns `{id, username, role, language, createdAt}` only | PASS | List keys are exactly those 5; sorted; en "Nov 27, 2026", nb "27. nov. 2026"; Kid/Grown-up and Barn/Voksen. No `pbkdf2`, hash or PIN in any API response (list, create, `/api/me`) |
| ENH-0007 | Create kid → appears at once, "User … created", kid can sign in | PASS | `qa-learner` created in the console (201, status "User qa-learner created."), kid signed in through the login form in en ("Hello, qa-learner!") and nb ("Hei, qa-learner!"). e2e create-and-sign-in passes in en and nb on 3 projects |
| ENH-0007 | PIN rules: admin 6–8, learner 4–8, otherwise translated message + 400 | PASS | API: kid 4 and 8 digits → 201; 3, 9, `12a4`, `" 1234"`, `"1234 "`, Arabic-Indic and full-width digits, number type, empty → 400 `VALIDATION`. Admin 6 and 8 → 201; 4, 5, 9 → 400. UI: grown-up "A grown-up's PIN must be 6 to 8 numbers." / "PIN-koden til en voksen må være 6 til 8 tall." (e2e) |
| ENH-0007 | Taken username (any case) → "That username is taken", 409, nothing stored | PASS | 409 `USERNAME_TAKEN` for `qa-admin`, `QA-ADMIN`, `qa-learner`, `Qa-Learner`, also with role admin; user count unchanged; UI message in e2e en/nb |
| ENH-0007 | Mismatched PINs / bad username caught before sending | PASS | e2e (0 POSTs sent); empty submit shows the username and PIN messages and focuses the username (en/nb). Usernames `æøå`, `kåre`, emoji, space, 2 and 21 chars → 400 on the API |
| ENH-0007 | Learner: 403 on GET/POST, `/admin` → home. Signed out: 401, `/admin` → login | PASS | `qa-learner`: GET and POST `/api/admin/users` → 403 `FORBIDDEN`, also `/api/admin` and `/api/admin/users/`; `/admin` → `/` (en, nb). Anonymous: 401 `AUTH_REQUIRED`; `/admin` → `/login` |
| ENH-0007 | 375 px + tablet, ≥ 44 px targets, en/nb, keyboard only, axe clean | PASS | 375 px (en, nb) and 820 px (nb): no horizontal scroll, no visible control under 44×44. Tab order: language switcher → Back → Username → Kid/Grown-up → PIN → PIN again → Language → Create. axe (WCAG 2.1 A/AA): 0 violations at 1280/375/820 px, en and nb, also with form errors. Beyond the AC: 200% text breaks the layout (BUG-0006, BUG-0007) |
| TASK-0007 | Unknown app id → `404 APP_NOT_FOUND` on `/api/apps/<id>/*` | PASS | `nope`, `NOPE`, `demo-counter` (test fixture, correctly not shipped), `__fixtures__`, `tell-time`, `__proto__`, `constructor`, `toString`, `hasOwnProperty`, `æøå`, `..%2Fadmin`, a 2000-char id: GET progress and POST results all 404 `APP_NOT_FOUND`; `GET /api/apps/nope` 404 |
| TASK-0007 | Auth on `/api/apps/*` | PASS | Signed out: `/api/apps`, `/api/apps/nope/progress`, POST results → 401 `AUTH_REQUIRED`. Signed in: `GET /api/apps` → `{"apps":[]}`. POST results without Origin → 403 `FORBIDDEN` |
| TASK-0007 | `/apps/:appId` host: "We couldn't find that game." + link home | PASS | en "We couldn't find that game." + "Back to the start page"; nb "Vi fant ikke det spillet." + "Tilbake til startsiden"; the link goes to `/`. Unicode, 300-char and `__proto__` ids show the same page with no overflow. Signed out → `/login`. axe clean. Wording differs from the admin page (BUG-0008, S4) |
| TASK-0007 | No CSP violations now that Zod and React Router are in use | PASS | `securitypolicyviolation` listener + console check on login, home (kid and admin), `/admin` (all viewports, en/nb, incl. validation and error states), `/apps/*`: 0 violations, 0 page errors, 0 third-party requests, no 4xx/5xx on assets. The e2e `cspViolations` fixture was green on all 192 tests |
| TASK-0007 | Contract types, fixture app progress/results, 400 with nothing written, `initialProgress`, lazy chunk, docs section | Covered by integration/unit tests | Not observable on staging with an empty registry (per brief); see the unit row |
| TASK-0020 | Locked-out section states the 5/15 per nickname and 20/15 per connection rules, shared home connection, ends by itself, retrying does not extend it | PASS | Matches `USERNAME_POLICY` and `CLIENT_POLICY` in `src/worker/auth/rate-limit.ts` (limit 5 and 20, window and lock 15 min; the lock is checked before failures are recorded) |
| TASK-0020 | Unlock and new PIN are planned (ENH-0008), wait 15 min; "Edit a user" marked planned | PASS | Both in the section; the link says "(see Edit a user, planned)" and that section says "Planned (ENH-0008), not in the app yet" |
| TASK-0020 | No contradiction with the user guide "about the pause" and the runbook "Login is rate-limited"; plain words | PASS | Same numbers and behaviour in all three. Out of scope: the admin-guide "Status: stub" banner and runbook "admin console is not built yet" are now stale; noted on TASK-0029 |
| TASK-0013 | Runbook "Create the first admin" rewritten, TODO removed | PASS | Section has "How the code is made", Scrum Master steps (`gh run list`, `gh run download <run-id> -n admin-setup-code`), parent steps (button name "Create account" matches `setup.json`), and limits. No `TODO(TASK-0006, TASK-0013)` left. CHANGELOG line present. All other ACs passed on 2026-11-26 |

## Exploratory testing
- Charters covered: (1) Admin authz and data exposure across kid, anonymous and admin. (2) PIN
  and username edge input: unicode digits, æøå, emoji, whitespace, types, boundaries. (3) App id
  edge cases, including prototype keys, path tricks, unicode and very long ids. (4) Admin console
  on phone, tablet and desktop in en and nb, keyboard-only, and at 200% text. (5) Error states:
  offline, server 500, slow network with repeated clicks on Create.
- Observations:
  - Offline create shows "Can't reach SkillQuest. Check your internet connection and try
    again." A 500 shows "Something went wrong on our side. Try again later." The form keeps
    its input in both cases.
  - On a slow network (2.5 s), clicking Create three times sends only **one** POST. The button
    is not visibly disabled or labelled "Creating…" while it waits. This is a minor feedback
    gap, not filed.
  - At 200% text on a 375 px phone, the language buttons cover the page heading on `/login`,
    `/` and `/admin` (BUG-0006). `/admin` scrolls sideways by 269 px, and the Sign in button
    is 26 px too wide (BUG-0007). At 100% everything fits.
  - The not-found page says "start page", while the admin page says "home page" (BUG-0008).
  - `/apps` and `/apps/` render the home page without changing the URL. This is harmless and
    was not filed.
  - `qa-learner` has the stored language `en`, but it gets nb in an nb-NO browser. This
    is expected until ENH-0005 lands, and a note was added there.
  - Staging data after this run: `qa-admin`, `qa-learner`, QA probe users `e2e-qa-*` (two of
    them admins with random PINs nobody knows), and users from the e2e spec. The spec's 3
    `grown-*` admins use a PIN that is hard-coded in `e2e/admin-users.spec.ts`. The repo is
    private and staging has test data only, so the risk is low. Noted on TASK-0024 for cleanup
    once ENH-0008 can delete users.

## Non-functional
| Check | Tool | Result |
|---|---|---|
| Accessibility | axe-core (WCAG 2.1 A/AA) via Playwright | 0 violations: login, kid home (en/nb), not-found page (en/nb), `/admin` at 1280/375/820 px in en and nb, with and without form errors. e2e axe specs green |
| Resize text 200% | manual (root font-size 200%) | FAIL: BUG-0006 (overlap), BUG-0007 (sideways scroll) |
| Performance | Lighthouse | Not run in this batch (item verification, not the sprint regression; TASK-0027 plans it in CI) |
| Security headers / HTTPS | smoke `security-headers.spec.ts`, `https-redirect.spec.ts` | PASS on staging and production (headers on `/` and `/api/health`; http → 301 https) |
| CSP | securitypolicyviolation listener | 0 violations on every page visited |
| CSRF | API probe | Missing or foreign Origin and `text/plain` → 403 `FORBIDDEN` on `/api/admin/users` and `/api/apps/*/results` |
| Third-party requests / broken links | Playwright request log | None |

## Findings filed
| ID | Type | Severity/Value | Title |
|---|---|---|---|
| BUG-0006 | bug | S3 | With large text on a phone, the language buttons cover the page heading |
| BUG-0007 | bug | S3 | With large text on a phone, the admin page and the sign-in button are wider than the screen |
| BUG-0008 | bug | S4 | The link back to the home page has two different names (start page vs home page) |

Notes added to existing items: TASK-0029 (stale docs), TASK-0024 (staging cleanup of `grown-*`
admins), ENH-0005 (language set by the admin).

## Post-release smoke check v0.2.0 (production)
https://skillquest.eikeli.workers.dev reports `{"status":"ok","db":"ok","version":"cc7806d"}`
(`v0.2.0`). The read-only smoke passes **11/11**: health, home, the login page in en/nb,
`/api/me` 401, CSRF 403, security headers, and the https redirect. Nothing was created, and no
sign-in was attempted on production.

## Risks / not tested
- On staging, the plug-in contract (fixture app, writes to progress and results, 400 with
  nothing written, `initialProgress`, lazy chunk) can only be covered by integration tests,
  because the registry is empty. End to end follows with ENH-0010.
- No manual WebKit/iOS pass and no Lighthouse in this batch. Both belong in the sprint
  regression.
- Staging accumulates test users until ENH-0008 and TASK-0024 land.
- The admin-chosen language does not apply at sign-in until ENH-0005 lands.

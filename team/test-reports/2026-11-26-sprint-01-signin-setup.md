# Test report — sign-in, lockout and admin setup (/setup) — sprint 01

| | |
|---|---|
| Date | 2026-11-26 15:30–16:00 UTC |
| Tester | qa-engineer |
| Environment | staging — https://skillquest-staging.eikeli.workers.dev (`/api/health` version `f5129e5`) |
| Commit | `f5129e5` deployed on staging. Local `main` was `80e8316` (a backlog-only commit on top, no code change). |
| Items under test | TASK-0013, ENH-0002, ENH-0003, TASK-0016 |
| **Verdict** | **GO** (no open S1/S2; see "Risks" for the open TASK-0013 doc criterion) |

## Summary
The staging bootstrap code (Deploy-staging run 45832134426) was redeemed on `/setup`. The code was typed in lower case with spaces and padding. This created the staging-only QA admin `qa-admin`, signed it in, and landed on the home page. A second redeem gives the same `400 SETUP_INVALID` and the translated "That code doesn't work." message. Sign-in, sign-out, cookie flags, CSRF, validation, keyboard use, mobile layout and the PIN lockout all work in en and nb, and the setup rate limit works. No bugs were found. The functional criteria of all four items pass. TASK-0013 stays `in-test` only because its last criterion (rewrite the runbook "Create the first admin") is not on `main` yet. That is documentation, not a release blocker. **GO** for production.

## Automated results
| Suite | Command | Passed | Failed | Skipped | Duration |
|---|---|---|---|---|---|
| Unit + component + integration (local, 80e8316) | `NODE_OPTIONS=--use-system-ca npm test` | 397 vitest (28 files) + 27 script tests | 0 | 0 | ~1.5 min |
| E2E against staging (3 projects) | `BASE_URL=https://skillquest-staging.eikeli.workers.dev E2E_ENV=staging NODE_OPTIONS=--use-system-ca npm run test:e2e` | 120 | 0 | 42 | 3.8 min |
| Smoke against staging (TASK-0016) | `BASE_URL=https://skillquest-staging.eikeli.workers.dev E2E_ENV=staging EXPECTED_VERSION=f5129e5 NODE_OPTIONS=--use-system-ca npm run test:smoke` | 11 | 0 | 0 | 19.5 s |
| Staging QA scripts (Playwright + fetch, not committed) | phases A–E below | 126 | 0 (+2 script artefacts, see note) | 0 | ~25 min incl. waiting out the rate-limit window |

The 42 e2e skips are by design on remote targets: the sign-in specs need `E2E_LEARNER_*`, which staging does not have yet (there is no `qa-learner` until the admin console exists, ENH-0007). Lockout, wrong-code and redeem specs are local-only. The setup page specs (translations, keypad, touch targets, keyboard, axe) did run against staging and passed.

Script artefact note: in phase B, "still signed in after reload" failed twice because the script read the page while it still showed "Loading..." (the app checks `/api/me` before it renders). A re-run with web-first waits passed 4/4 (3 reloads + new tab). This is not a product defect.

Staging QA scripts by phase:

| Phase | Scope | Passed | Failed |
|---|---|---|---|
| A | TASK-0013 redeem, second redeem, no admin reveal | 20 | 0 |
| B | ENH-0002 sign in/out, cookies, CSRF, validation, keyboard, mobile | 50 (+4 re-check) | 2 (script artefact, see note) |
| C | ENH-0003 lockout with a throwaway nickname | 16 | 0 |
| D | Exploratory: axe, mobile, /setup validation | 25 | 0 |
| E | TASK-0013 setup rate limit (run last) | 11 | 0 |

## Acceptance verification
| Item | Criterion | Result | Evidence / note |
|---|---|---|---|
| TASK-0013 | Migration creates `admin_setup_codes` | PASS | Integration and script tests (`scripts/admin-code.test.mjs` against all migrations). Staging deploy step found the table. |
| TASK-0013 | `npm run admin:code` format, hash only, 24 h, other codes deleted | PASS | Script tests 27/27 (format, Crockford normalisation parity over 300 random codes, hash only on argv). Not re-run by hand. |
| TASK-0013 | Pipeline makes a code only with zero admins and no live code, masked, summary + 1-day artifact | PASS | Run 45832134426: artifact `admin-setup-code` downloaded. It holds the env, the `/setup` link, the code and its expiry (2026-11-27T13:46:00Z). Later deploy 45837318536 made no new code (tech-lead log). |
| TASK-0013 | Redeem in any case, with or without dashes or spaces, creates an admin, signs in, lands on home | PASS | UI redeem with the code **lower case, spaces instead of dashes, leading and trailing spaces**: `201 {user:{username:"qa-admin", role:"admin"}}`, `Set-Cookie sid=…; Max-Age=2592000; Path=/; HttpOnly; Secure; SameSite=Lax`, URL `/`, "Hello, qa-admin!", `/api/me` role admin, no page errors. Only one live code exists, so the dashed, no-separator and mixed-case forms were checked against the normaliser in unit tests and in the second-redeem cases below (the UI accepted and sent each form). |
| TASK-0013 | Wrong / used code, or bootstrap code with an admin present, gives the same `400 SETUP_INVALID` and "That code doesn't work. Ask for a new one." | PASS | Wrong code with zero admins and the used code with an admin present gave **byte-identical** responses (status, body `{"error":{"code":"SETUP_INVALID"}}`, content type, no cookie, no Retry-After). UI en: "That code doesn't work. Ask for a new one." UI nb: "Den koden virker ikke. Be om en ny." The user stays on `/setup` and is not signed in. |
| TASK-0013 | Parallel redeem gives exactly one admin | PASS (integration) | `src/worker/routes/setup.test.ts`, part of the 397. Not repeatable on staging (single code). |
| TASK-0013 | 5 wrong codes per client per 15 min, then `429 RATE_LIMITED` | PASS | Run last, in a fresh window (15:54Z, after the 15-min window of the earlier 4 wrong codes ended). Wrong codes 1–5 (dashed, spaced, no separators) → `400 SETUP_INVALID`; the 6th → `429 {"error":{"code":"RATE_LIMITED","details":{"retryAfter":900}}}` with `Retry-After: 900`. A malformed code while locked → 429. UI lock message en "Too many tries. Wait 15 minutes and try again.", nb "For mange forsøk. Vent 15 minutter og prøv igjen.". The setup lock does not affect `/api/auth/login`. |
| TASK-0013 | Short or non-digit admin PIN, or a taken username, gives a translated validation message (`400 VALIDATION` / `409 USERNAME_TAKEN`) | PASS / 409 integration only | API: username `æøå`, PIN of 5 and 9 digits → `400 VALIDATION` with `fields`. UI blocks a 5-digit PIN and mismatched PINs before sending (e2e on staging, en and nb). `409 USERNAME_TAKEN` needs a working code and zero admins, so it is covered by integration tests only. |
| TASK-0013 | Fully translated, keyboard-usable, `inputmode="numeric"`, touch targets ≥ 44 px, never says whether an admin exists | PASS | e2e `setup.spec.ts` on staging (3 viewports). Phase D on iPhone SE (375 px) in nb: all inputs 272×58 and the button 272×63, no horizontal overflow, the nb error state has no English words, axe clean. PIN fields: `inputmode=numeric`, `type=password`, `autocomplete=new-password`. The code field has `autocomplete=one-time-code` and `autocapitalize=characters`. **The rendered `/setup` text (en and nb) and the HTML were identical before and after the admin existed**, and the page never contains "admin". After sign-in, `/setup` sends the user to `/`. |
| TASK-0013 | Worker logs only "setup code redeemed (bootstrap, <env>)" | PASS (integration) | Asserted in `setup.test.ts`. Staging logs not read (no tail access from QA). |
| TASK-0013 | `docs/runbook.md` "Create the first admin" rewritten, TODO removed | **NOT MET** | On `main` (80e8316) the section still says "*Planned (TASK-0013 …); not built yet.*" and has no plain-language parent steps. There is also no CHANGELOG entry for TASK-0013. This is tech-writer work already listed on TASK-0013, and `docs/**` is outside QA's scope in this batch. |
| ENH-0002 | "QA-Admin" / PIN signs in, lands on home, `/api/me` returns username, role, language | PASS | en and nb UI, mixed-case username: 200, greeting "Hello/Hei, qa-admin!", `/api/me` `{id, username, role:"admin", language, createdAt}`, no hash field. |
| ENH-0002 | Wrong PIN and unknown user give the same message and no cookie | PASS | Both `401 {"error":{"code":"AUTH_INVALID"}}`, identical, no Set-Cookie. UI texts in en and nb checked by e2e on staging (unknown username, 3 viewports). |
| ENH-0002 | Bad PIN or username format gives a form message and `400 VALIDATION` | PASS | `123`, `123456789`, `12a4`, Arabic-Indic `١٢٣٤`, `æøå`, 2 chars, 21 chars, a name with a space, 100 kB fields and malformed JSON all → `400 VALIDATION` (never 5xx). The form catches a short PIN without sending (e2e). |
| ENH-0002 | Reload keeps you signed in; Sign out deletes the session and goes to /login | PASS | 3 reloads and a new tab stay signed in. After Sign out, `/api/me` → 401 and **replaying the old `sid` → 401 `AUTH_REQUIRED`**, so the session is gone on the server. API logout → 204 with `Max-Age=0`. |
| ENH-0002 | Signed out, app routes go to /login and API routes give `401 AUTH_REQUIRED` | PASS | `/`, `/admin`, `/apps/tell-time`, `/some/deep/path?x=1` → `/login`. `/api/me` without a cookie and with a bogus sid → 401. |
| ENH-0002 | No plain PIN in the DB, hash format, sessions store sha256 | PASS (integration) | `auth.test.ts`, `pin.test.ts`. Staging D1 not inspected (QA has no remote D1 access, by design). |
| ENH-0002 | Cookie `HttpOnly; Secure; SameSite=Lax; Path=/`; non-JSON or foreign Origin gives 403 | PASS | Set-Cookie on login and setup: `Max-Age=2592000; Path=/; HttpOnly; Secure; SameSite=Lax`. Browser cookie store agrees. `text/plain` → 403 FORBIDDEN, foreign Origin → 403 FORBIDDEN (also on `/api/setup`). |
| ENH-0002 | `inputmode="numeric"`, ≥ 44 px targets, labels, keyboard only | PASS | Pixel 7 nb: username and PIN 364×58, button 364×63. Keyboard only: Tab to username, type, Tab, type PIN, Enter signs in. Tab to "Logg ut", Enter signs out. Language switch buttons are 44 px high. |
| ENH-0003 | 5 wrong PINs, then the 6th gets `429 RATE_LIMITED` with `retryAfter` and a friendly message | PASS | Throwaway unknown nickname `qa-lock-*`: attempts 1–5 → 401, 6th → `429 {"error":{"code":"RATE_LIMITED","details":{"retryAfter":900}}}` with `Retry-After: 900` and no cookie. The upper-case form of the name is locked too. UI en: "Too many tries. Wait 15 minutes and try again." nb: "For mange forsøk. Vent 15 minutter og prøv igjen." `qa-admin` was **not** locked and still signs in afterwards. |
| ENH-0003 | After the lock expires, the right PIN works and the counter resets | PASS (integration) | `auth-rate-limit.test.ts`, injected clock. Not waited out on staging. |
| ENH-0003 | 20 failures from one client → 429 | PASS (integration) | Not run on staging (docs/testing.md 2.2: it would lock the tester's IP). This session used about 13 of the 20 client failures. |
| ENH-0003 | A locked unknown user looks the same as a locked existing user | PASS (integration) | Byte-identical test in `auth-rate-limit.test.ts`. Not done on staging, because it would need locking a real account. |
| ENH-0003 | No raw IP in `login_attempts`, purge after 24 h | PASS (integration) | `auth-rate-limit.test.ts`. |
| TASK-0016 | Login page smoke in en and nb (the item has no written criteria; checked against the developer note) | PASS | `e2e/smoke/login-page.spec.ts` against staging: en and nb render, `<html lang>` matches, `/api/me` 401, foreign Origin 403. 11/11 smoke. |

## Exploratory testing
- Charters covered: setup code input forms (case, spaces, padding, dashes, no separators); the "admin exists" leak through page text, HTML and API response; signed-in visit to `/setup`; unicode and boundary input (æøå, Arabic-Indic digits, 2/21-char names, 100 kB fields, malformed JSON); session replay after logout; keyboard only; mobile (iPhone SE 375 px, Pixel 7) in nb; text overflow; untranslated strings; axe on the signed-in home page (en, nb mobile) and on `/setup` (nb mobile, also in the error state).
- Observations:
  - qa-admin's stored language is `en`. Signing in from an nb-NO browser with no `lang` cookie keeps the UI in nb. docs/testing.md 2.4 expects the user setting to win, but that is ENH-0005 (ready, not built). A note was added to ENH-0005, no bug.
  - The static `index.html` has `<html lang="en">` until the JS sets the language. The loading text is translated ("Laster ..."). Fine.
  - `POST /api/auth/logout` without an `Origin` header → 403. Browsers always send `Origin` on these fetches, so this is acceptable.
  - The setup code field has no `inputmode` (correct, because it contains letters) and `maxlength=20`.
  - Setup `400 VALIDATION` responses did not use up the wrong-code budget in practice (3 sent after 4 wrong codes, then still 400, not 429).

## Non-functional
| Check | Tool | Result |
|---|---|---|
| Accessibility | axe (`@axe-core/playwright`, WCAG 2.1 A/AA) | No serious or critical violations: login, login with errors, nb login (e2e), `/setup` (e2e, plus nb mobile and its error state), signed-in home as admin (en desktop, nb mobile). |
| Performance | Playwright navigation timing (Lighthouse not run, see Risks) | `/setup` TTFB 251 ms, DOMContentLoaded 1.16 s, HTML 695 B (warm). The first navigation of that browser run had TTFB 4.0 s (one sample, likely a cold start plus the corporate TLS proxy). Not filed, watch it in the next run. |
| Security headers / HTTPS | `curl -I --ssl-no-revoke`, smoke `security-headers.spec.ts`, `https-redirect.spec.ts` | `/setup` sends CSP (`default-src 'self'`, `frame-ancestors 'none'`, …), HSTS `max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, COOP, Permissions-Policy. http → 301 https (smoke). |

## Findings filed
| ID | Type | Severity/Value | Title |
|---|---|---|---|
| — | — | — | No new bugs. Note added to ENH-0005 (stored language does not win yet). |

## Risks / not tested
- **TASK-0013 doc criterion is open.** The runbook "Create the first admin" still says "planned, not built", and there is no CHANGELOG entry. Before the parent redeems on production, the Scrum Master needs those steps. The artifact text itself has plain instructions, so this does not block the release. TASK-0013 stays `in-test` until the runbook lands, and QA re-checks only that criterion.
- Lighthouse was not run: the on-demand `npx lighthouse` download was blocked in this environment. The performance row uses navigation timing only. Proposal: add Lighthouse as a devDependency or a CI job (devops).
- Not verifiable on staging by design: D1 contents (hash formats, no raw IP), Worker log lines, lock expiry, the 20-per-client lock, the parallel redeem and `409 USERNAME_TAKEN`. All are covered by the integration suite (397 green).
- Staging has `qa-admin` only. Write e2e specs that need `E2E_LEARNER_*` / `E2E_ADMIN_*` still skip on staging. A `qa-learner` can be created once the admin console exists (ENH-0007). The qa-admin PIN is in the local gitignored `.env` only (`STAGING_QA_ADMIN_USER`, `STAGING_QA_ADMIN_PIN`). It is not yet a GitHub Actions secret, so CI cannot use it.
- The staging bootstrap code is now used. Staging has an admin, so no new codes will be made (as designed).

# Testing

Owner: qa-engineer. Stack and design: [ADR-0001](adr/0001-stack.md), [architecture](architecture.md).
Release policy: [`team/PRODUCT.md`](../team/PRODUCT.md) (auto-release on QA GO with no open S1/S2;
the first production release needs the human's "go").

The product is a learning app for kids aged 10 to 14 who use it on tablets and phones. The users
are small children and the login is a short PIN, so the riskiest areas are **auth and rate
limiting**, **admin authorization**, **i18n completeness (en/nb)** and **correctness of the game
logic**. A wrong clock answer marked "correct" teaches the wrong thing, which counts as a real bug.

## 1. Test pyramid

| Level | Tool | Location | Runs | Speed | Share |
|---|---|---|---|---|---|
| Unit | Vitest (node / jsdom) | `src/**/*.test.ts(x)` next to the code | local, CI on every push/PR | ms | most tests |
| Component | Vitest + Testing Library + jsdom | `src/client/**/*.test.tsx`, `src/apps/*/client/*.test.tsx` | local, CI | ms | some |
| API / integration | Vitest + `@cloudflare/vitest-plugin` (Vitest project `worker`: workerd, real local D1 with migrations applied) | `src/worker/**/*.test.ts` | local, CI | 10s of ms | many |
| E2E | Playwright (Chromium, projects `desktop-chromium`, `mobile-chromium`, `tablet-chromium`) | `e2e/**/*.spec.ts` | local, CI (against the local app) | seconds | few, one per user flow |
| Smoke | Playwright project `smoke`, tests in `e2e/smoke/` tagged `@smoke` | `e2e/smoke/` | after every staging and production deploy, or on demand against any URL | < 1 min total | handful |

Rule of thumb: **push every check to the lowest level that can catch it.** Clock maths, wording
and scoring are unit tests. Rate-limit windows, authz and DB effects are integration tests with
injected time. E2E proves that the pieces are wired together and that a kid can actually click
through a flow on a small screen.

> Directory layout (settled by tech-lead, matches `docs/architecture.md` section 8): all Playwright
> specs live in **`e2e/`** (`testDir: 'e2e'`). Smoke specs live in **`e2e/smoke/`** and every smoke
> test is tagged `@smoke`. The `smoke` project matches only `e2e/smoke/**` and greps `@smoke`.

## 2. What each level covers

### 2.1 PIN auth and sessions (ENH-0002)

| Level | Checks |
|---|---|
| Unit | `hashPin` output has the format `pbkdf2-sha256$<iter>$<salt_b64>$<hash_b64>`; `verifyPin` accepts the right PIN and rejects a wrong one; the same PIN with two salts gives different hashes; a different pepper does not verify; the comparison is constant-time (compares digests); the shared validators in `src/shared/auth.ts` (ADR-0001 Amendment 1): username `[a-z0-9_-]{3,20}` case-insensitive and normalised to lowercase, PIN 4 to 8 digits (reject `123`, `123456789`, `12a4`, `" 1234"`, unicode digits like `١٢٣٤`, `æøå`). |
| Integration | Login 200 + `Set-Cookie sid` with `HttpOnly; Secure; SameSite=Lax; Path=/`; wrong PIN and unknown user give the **identical** 401 `AUTH_INVALID` and no cookie; `/api/me` 401 `AUTH_REQUIRED` without a cookie; logout deletes the session row; the DB holds no plain PIN and sessions store only `sha256(token)`; POST without `application/json` or with a foreign `Origin` gets 403; a missing `PIN_PEPPER` fails closed with 500; deleting a user or changing a PIN deletes their sessions; a pending account request cannot log in. |
| E2E | `e2e/auth.spec.ts`: login, home page, reload (still signed in), logout, in **en and nb**; a wrong PIN and an unknown username show the same translated message and set no cookie; a too-short PIN is caught by the form; the PIN field has `inputmode="numeric"` and the controls are big enough to tap; the whole flow works keyboard-only; signed out, every app route goes to `/login`; cookie flags; foreign `Origin` and non-JSON POST get 403. Skips on production (writes sessions). |
| Smoke | `e2e/smoke/login-page.spec.ts` (TASK-0016): the login page renders in en and nb with a matching `<html lang>`; `GET /api/me` without a cookie gives 401 `AUTH_REQUIRED`; a login POST with a foreign `Origin` gives 403 `FORBIDDEN`. Read-only, no sign-in. |

### 2.2 Rate limiting (ENH-0003, ENH-0006)

Covered almost entirely by **integration tests with injectable time**, never by waiting 15 minutes.

- 5 wrong PINs for one username within 15 min: the 6th attempt, **even with the right PIN**, gets 429 `RATE_LIMITED` with `retryAfter`.
- After the window expires, the right PIN succeeds and the counter resets.
- 20 failures from one client key across different usernames: 429 for that client.
- A locked unknown username gives a response identical to a locked existing user (status, body, headers).
- `login_attempts` contains no raw IP. Client keys are HMACs, and rows older than 24 h are purged on write.
- Account requests: the 4th request per client per hour gets 429; when 20 are pending, `409 REQUESTS_FULL`.
- Integration: `src/worker/routes/auth-rate-limit.test.ts`, with an injected clock.
- E2E: `e2e/lockout.spec.ts` (local/CI only, en and nb): after 5 wrong PINs, the 6th try shows
  "Too many tries. Wait 15 minutes and try again." Each test uses a fresh unknown username, so no
  seed account is locked.
  **Never run lockout tests against staging or production.** The per-client limit would lock
  out the CI runner or the tester's IP.

### 2.3 Admin flows (TASK-0013, TASK-0010, ENH-0007..0009)

- Integration, an **authz matrix**: every `/api/admin/*` route is called as anonymous (expect 401), as a learner (expect 403) and as an admin (expect 2xx). The matrix is driven from the route list, so a new admin route without a guard fails the test.
- Create user: validation, duplicate username in a different case is rejected, the PIN is stored hashed.
- Edit user: username / PIN / role / language. A PIN change invalidates that user's sessions.
- Delete user: cascades sessions, progress and results. An admin **cannot delete themselves or the last admin**.
- Approve request: creates the user with the request's hash and language, and removes the request. Reject: deletes it. A username taken in between makes the approval fail cleanly.
- Admin setup codes (TASK-0013/TASK-0010, ADR-0003): single use, 24 h expiry, only the hash stored, a bootstrap code is refused once an admin exists, a parallel redeem creates exactly one admin, a recovery code never touches learners. The rules are in [architecture.md, Setup code rules](architecture.md#setup-code-rules-post-apisetup).
  - Built for TASK-0013: integration `src/worker/routes/setup.test.ts` (happy path, wrong/expired/used code, bootstrap with an admin present, parallel redeem, `s:<client>` rate limit, admin PIN length, log line); unit `src/shared/setup-code.test.ts` and `src/shared/setup.test.ts`; component `src/client/pages/SetupPage.test.tsx`; script tests `scripts/admin-code.test.mjs` (including a parity check against `src/shared/setup-code.ts`); e2e `e2e/setup.spec.ts`.
  - Built for TASK-0010 (recovery codes): integration `src/worker/routes/setup.test.ts` (an admin's PIN reset ends all their sessions and clears the username lock; a free username creates a new admin, also with zero admins; a learner's username gives `SETUP_INVALID` and changes nothing; a pending request gives `409`; a wrong code is invalid while a recovery code is live; parallel redeems give one `201`); component `SetupPage.test.tsx` (the "Forgot your PIN?" line); script tests `scripts/admin-code.test.mjs` (`--purpose recovery`, a live recovery code blocks a bootstrap code, `cf-deploy.mjs admin-recovery-code` with the fake wrangler: masking, no leak, summary, artifact; static checks on `admin-access.yml`: dispatch only, one choice input, `contents: read`, step-scoped secrets); e2e in `e2e/setup-redeem.spec.ts` (see [The setup redeem spec](#the-setup-redeem-spec)).
- Built for ENH-0007 (list and create users): integration `src/worker/routes/admin.test.ts` (401 signed out and 403 for a learner on GET and POST with nothing stored, CSRF refusal, sorted list without PINs or hashes, create a learner who can then sign in, create an admin with a 6 to 8 digit PIN, the configured iteration count, 400 `VALIDATION` incl. a non-JSON body, 409 `USERNAME_TAKEN` for a pending request and for a second create, 500 without a pepper); unit `src/shared/admin.test.ts` (role-aware PIN rule); component `src/client/pages/AdminPage.test.tsx`; e2e `e2e/admin-users.spec.ts` (see [The admin console spec](#the-admin-console-spec)). The authz matrix is a hand-written list of the two routes today, not driven from the route list.
- E2E: an admin creates a user, the new user logs in *(built, ENH-0007)*; a kid requests an account, the admin approves it, the kid logs in *(planned, ENH-0009)*; a learner does not see the admin link, and `/admin` sends them to the home page *(built, ENH-0007)*.

### 2.4 i18n en/nb (ENH-0001, ENH-0005)

- Unit **parity test**: every key in every core namespace (today `common`, `auth`, `setup`, `admin`, `apps`, `home` and `settings`) and every app namespace (`app.<id>`) exists in both `en` and `nb`, and no value is empty. On failure the test names the missing key. This test is release-blocking.
- Unit: the interpolation placeholders (`{{name}}`) are the same in `en` and `nb` for each key.
- Unit: every API error code in `src/shared` has a `common.errors.<CODE>` entry.
- Unit: language resolution, where `nb`, `no` and `nn` map to `nb`, anything else to `en`, and the order is user setting, then `lang` cookie, then `navigator.language`.
- Integration: `PATCH /api/me` accepts `en|nb` and returns 400 `VALIDATION` for anything else.
- E2E: with `locale: 'nb-NO'` and no cookie, the login page is Norwegian; switching language changes the text without a reload, updates `<html lang>` and sets the `lang` cookie; a stored user language wins on a new browser context.
- Built for ENH-0005: integration `src/worker/routes/me.test.ts` (`PATCH /api/me`); unit `src/shared/me.test.ts`; component `src/client/components/language/LanguagePicker.test.tsx`; e2e `e2e/language.spec.ts`: choosing Norsk in Settings switches at once and is stored; another browser uses the stored language over its browser language and `lang` cookie; a change on one device is used on the next sign-in on another; the home-page language buttons store the choice too; axe on `/settings` (en, nb); a kid with English stored gets English in an nb browser, also after a reload; `PATCH /api/me` 400 and 401. Each test signs in as its **own** new kid made through the admin API, and the spec skips on production.
- **Rule for signed-in specs:** after sign-in the UI uses the account's stored language, not the browser language (ENH-0005). A spec that signs in as a shared seed or `E2E_*` account must not assume the browser language. If it needs a language, create its own user (as `language.spec.ts` does), or switch the page language and abort the `PATCH /api/me` so the shared account is never changed (as `home.spec.ts` and `admin-users.spec.ts` do).
- Exploratory: look for untranslated English in nb screens, text overflow (Norwegian strings are often longer), and æøå rendering in usernames and UI.

### 2.5 "Tell the time" game logic (ENH-0010..0013)

Game logic lives in `src/apps/tell-time/logic/` as pure functions, so it can be tested
**exhaustively** (there are only 720 distinct times on a 12-hour clock).

- **Time to angle**: the minute hand is `minute * 6` degrees; the hour hand is `(hour % 12) * 30 + minute * 0.5` degrees. Test the table for 00:00, 03:00 (90 / 0), 06:30 (195 / 180), 09:45 (292.5 / 270), 12:00 = 00:00, and 23:59. Test every minute of the day for: 0 ≤ angle < 360, the hour hand moves between the hour marks (it is not snapped to the hour), and the 12-hour and 24-hour forms of the same time give the same angles.
- **Angle to time** (for "set the clock", ENH-0019): a round trip over all 720 times; snapping tolerance.
- **Wording**, per locale, exhaustively over all 5-minute steps and spot checks for every minute: en "quarter past three", "half past three", "twenty-five to four"; nb "kvart over tre", "halv fire", "fem på halv fire", "fem over halv fire", "kvart på fire". Special attention to the **hour roll-over** (nb "halv" refers to the *next* hour; 11:30 is "halv tolv" and 12:30 is "halv ett"), midnight and noon, and that `12:xx` and `00:xx` say "tolv"/"twelve".
- **Digital format**: `03:05` and `15:05` both shown as intended for the level, with zero padding.
- **Question generation**: each difficulty level only produces its allowed minutes (whole hours, then :00/:30, then quarters, then 5-minute steps, then any minute); answer options are distinct, contain exactly one correct answer, and have plausible distractors (e.g. swapped hands); a seeded RNG makes the tests deterministic.
- **Answer checking**: correct is accepted; an equivalent representation (15:00 vs 03:00 on an analog clock) is handled consistently with the question; off-by-one-minute is wrong; swapped hour/minute hands are wrong.
- **Scoring (`applyResult`)**: XP per correct answer, streak bonus, level thresholds, XP **capped per round**, implausible results rejected (more answers than questions, negative or impossibly short timings), `initialProgress()` shape, and `migrate` from older versions.
- Component: `AnalogClock` renders hands at the computed angles for a given time and has an accessible name (e.g. `aria-label` with the time in words) for screen readers.
- E2E: play one round on a phone viewport, answer one wrong (feedback shows the correct time and the rule), answer the rest right, and see XP and level update on the landing page.
- Built for ENH-0031 (levels 4 and 5): unit `src/apps/tell-time/logic/questions.test.ts` (levels 1 to 5 playable; level 4 asks every 5 minutes and level 5 any minute; at least half a round practises what is new; level 5 wrong options stay plausible) and integration `src/apps/tell-time/server.test.ts` (level up after 8 of 10 up to 5; 1 to 5 in four good rounds, then it stays at 5; a stored level outside 1..5 is clamped first).
- Built for ENH-0013 (wrong-answer explanation): unit `src/apps/tell-time/logic/explain.test.ts` (a rule category for every minute in en and nb, minute counts, where the hands point, the 12 → 1 roll-over, en and nb text for every category with `_one` / `_other` forms, and full sentences ending with the right time in words for all 720 times in both languages); component `src/apps/tell-time/client/App.test.tsx` (`AnalogClock` `highlight`: glow and a word on each hand, the hour word moves aside when the hands are close; the `Explanation` mascot slot only when a mascot is given; a wrong answer in en shows the explanation and a focused "Got it", then the next question).
- Property test `src/apps/tell-time/logic/explain.property.test.ts` (ENH-0013 review): for all 720 times in en and nb, the rule and minute count that `explain` picks are read back from the spoken words (`timeInWords`) and must match, and what it says about each hand must match where `handAngles` draws it (on, nearer this hour, halfway, nearer the next; on a number or between two). Also pins 3:16 at 98 degrees for the hour hand (ENH-0031).
- E2E `e2e/tell-time.spec.ts` (skips on production, it writes progress):
  - "plays a full round of 10" (nb): one wrong answer shows "Slik leser du klokka" in the `aria-live="polite"` status region, labels both hands on the clock (`data-highlight="true"`), hides **Neste** and focuses **Skjønner!**; right answers show no explanation.
  - On a 375 px phone: a wrong answer by keyboard only, **Skjønner!** focused and at least 44 px, no sideways scroll, axe clean; Space goes to the next question.
  - "level 4 to 5" (ENH-0031), **local targets only** (local and CI; it skips on staging): it creates its own kid through the admin API, sets level 4 in the local D1, checks that every time is a 5-minute step, gets 10 of 10, sees "Nytt nivå! Du er nå på nivå 5." and the card "Nivå 5", then deletes the kid. It has `retries: 2` and retries the admin sign-in while `e2e/setup.spec.ts` briefly removes the admin (BUG-0004).
  - "Otto cheers and helps on a 375 px phone" (ENH-0027), **local targets only**, en and nb, `retries: 2`: a new kid plays 8 of 10. On every right answer Otto (`game-mascot` in the status region) has mood `cheer`, one of the `game.right.*` lines and an `aria-hidden` picture, the answer buttons stay at least 44 px and **Next** is focused and in view. On a wrong answer he has mood `help` and one of the `game.wrong.*` lines, above "How to read it", and **Got it** is focused and in view. The result shows Otto cheering beside the title with `game.roundCheer`, no sideways scroll, axe clean. A third test with reduced motion checks that Otto changes mood with no animation. The nb "full round of 10" test also checks Otto's mood and line on each answer and the cheer on the result.
  - Built for ENH-0027 (unit and component): `src/client/components/mascot/GameMascot.test.tsx` and `src/apps/tell-time/client/App.test.tsx`.

### 2.6 Platform and plug-in contract (TASK-0002, TASK-0005, TASK-0007)

- `/api/health` gives 200 `{status:"ok", db:"ok", version}`, or 503 `degraded` when D1 throws (integration with a broken binding).
- Unknown SPA path gives `index.html`. Unknown `/api/*` gives JSON 404 `NOT_FOUND` (e2e `e2e/routing.spec.ts`).
- Schema: tables, unique lowercase usernames, `ON DELETE CASCADE` verified on D1.
- Plug-in contract with a **test-only fixture app**: a valid result upserts progress and appends a result; an invalid body gives 400 with nothing written; an unknown app gives 404 `APP_NOT_FOUND`; the app client is lazy-loaded as its own chunk.
  - Built for TASK-0007: integration `src/worker/routes/apps.test.ts` and `apps-host.test.ts` (with the fixture `src/apps/__fixtures__/demo-counter/`); unit `src/apps/registry.test.ts`, `src/apps/conventions.test.ts` (no direct `'zod'` import) and `src/shared/validation.test.ts`; component `src/client/pages/AppHost.test.tsx`; e2e `e2e/apps.spec.ts` (401 signed out, `APP_NOT_FOUND`, the "not found" page). Playing a round end to end comes with the first real app (ENH-0010).

### 2.7 Home page (ENH-0004)

- Component `src/client/pages/HomePage.test.tsx`, with the test-only fixture app passed in as
  `apps`: greeting, cards with level and XP or "New!", "No games yet", the error and
  "Try again", the Admin link for admins only, and the Settings link to `/settings`. Unit
  `src/client/components/home/apps.test.ts` (`joinApps`).
- E2E `e2e/home.spec.ts` in en and nb: a learner sees the greeting and "No games yet" and no
  Admin link; when the game list fails, a friendly error, and "Try again" works by keyboard; a
  375 px phone has no sideways scroll and 44 px touch targets; keyboard and axe; an admin sees
  the Admin link (with the same admin-wait and `retries: 2` as `admin-users.spec.ts`). It signs
  in, so it skips on production. Cards are covered only by the component test until the first
  real app (ENH-0010) is installed.
- Built for ENH-0026 ("New!" until played): integration `src/worker/routes/apps.test.ts`
  (`played` and `lastPlayedAt`: never played, a 0-XP round counts as played, `lastPlayedAt`
  moves to the newest round, per user); unit `src/client/components/home/apps.test.ts`
  (`isNew` comes from `played`, not XP). E2E `e2e/home-new.spec.ts`: a new kid made through the
  admin API sees "New!", posts a Tell the time round with every answer wrong, then sees
  "Level 1" and "0 XP" and no "New!". Skips on production. If the Tell the time result schema
  changes, update the round it posts.

### 2.8 Session end (BUG-0009)

- Unit `src/client/api.test.ts`: a `401 AUTH_REQUIRED` calls the `onSessionEnded` listener once,
  with the path; no call when offline; the returned function removes the listener.
- Component `src/client/App.test.tsx`: a 401 from any call shows `/login` with "Please sign in
  first." (en) / "Du må logge inn først." (nb); a fresh signed-out visit and a wrong PIN show no
  message; signing in again removes it.
- E2E `e2e/session-ended.spec.ts`: clears the `sid` cookie, then saving the language on
  `/settings`, or going back to the home page, lands on `/login` with the message; a fresh visit
  and a wrong PIN show none. Skips on production.

### 2.9 Phone layout and large text (BUG-0010, BUG-0006, BUG-0007)

- E2E `e2e/layout.spec.ts` (WCAG 2.1 1.4.4 and 1.4.10). Pages: `/login`, `/setup`, `/`,
  `/settings`, `/apps/tell-time` and `/admin`, in en and nb.
  - On `mobile-chromium`: at 320 and 375 px, with 100% and 200% text, the language buttons do
    not overlap the h1, the h1 is on screen, and the page does not scroll sideways.
  - On `desktop-chromium` and `tablet-chromium`: the h1 and language-button checks only, at the
    project's own viewport and 100% text (no sideways-scroll check).
  - `/settings` has no language buttons, so there only the h1 is checked.
  - The signed-in tests skip on production. They switch the language with `PATCH /api/me`
    aborted, so the shared test accounts are not changed.
- To check the pages by eye, set `LAYOUT_SCREENSHOT_DIR` (see [How to run](#4-how-to-run)). The
  spec then saves a full-page shot of every page at 375 px and 200% text, named
  `s2-layout-<page>-<lang>.png`.

### 2.10 Otto the mascot (ENH-0022, ENH-0028)

- Component `src/client/components/mascot/Mascot.test.tsx`: each mood has its own pose; fixed
  square viewBox; decorative by default, or an image with a translated name when given `label`
  (en, nb); `prefers-reduced-motion` stops the animation; no external resources or inline
  styles (CSP); `MascotGreeting` keeps the line as normal text.
- E2E `e2e/mascot.spec.ts` in en and nb: Otto waves on the sign-in page; a wrong PIN switches him
  to "help" and leaves the error text unchanged; he greets the kid by name on the home page;
  axe on both pages; no animation with reduced motion; at 375 px with 200% text he does not
  overlap the heading, the language buttons, the form or the games. Tests that sign in skip on
  production.

## 3. Test data

| Environment | Data | How |
|---|---|---|
| Unit | In-memory fixtures and builders | Factory functions in the test files; seeded RNG for game logic |
| Integration | Fresh local D1 per test file (Miniflare), migrations applied in setup | Helpers such as `createUser({ role, pin })` that insert through the repository layer; a test-only `PIN_PEPPER` binding |
| Local / CI e2e | Seeded local D1 | `npm run db:migrate:local && npm run db:seed:local` (TASK-0005) creates **one admin and one learner** with documented test PINs. **Local only.** The seed must refuse to run against `--remote`. |
| Staging | Dedicated QA accounts `qa-admin` and `qa-learner`, created once by redeeming a staging setup code on `/setup` (ADR-0003; then the learner via the admin console) | Credentials stored as GitHub Actions secrets and local `.env`: `E2E_ADMIN_USERNAME`, `E2E_ADMIN_PIN`, `E2E_LEARNER_USERNAME`, `E2E_LEARNER_PIN` |
| Production | **No test data and no writes.** | The smoke suite is read-only there. |

Rules:

- Specs that create data use `uniqueUsername()` from `e2e/helpers/env.ts` (default prefix `e2e-`) and clean up after themselves through the admin API. Leftover `e2e-*` users on staging may be deleted at any time.
  - Exception until ENH-0008 adds delete: `e2e/admin-users.spec.ts` leaves the users it creates (prefixes `kid-` and `grown-`). On staging these may be deleted at any time too.
- Specs that write data call `test.skip(isProductionTarget(), 'writes data')`.
- Test PINs are not secrets locally, but staging QA PINs are. Never commit them and never use a family member's real account in tests.
- No personal data in fixtures: nicknames only, consistent with the product's privacy constraint.

## 4. How to run

Scripts are defined by devops in `package.json` (TASK-0001). Targets:

```bash
# Unit + component + integration (Vitest, incl. Workers pool), then the script tests
npm test
npx vitest run setup              # filter Vitest (args after `npm test --` go to the script tests)
npm run test:scripts              # only scripts/*.test.mjs (Node test runner)

# E2E against the local app: the webServer migrates and seeds the local D1, then starts `npm run dev`
npm run test:e2e
E2E_PORT=5183 npm run test:e2e   # use a free port if another dev server runs on 5173
npx playwright test e2e/routing.spec.ts --project=desktop-chromium   # one file, one project
                                  # (also runs the small local-d1 and zero-admin projects;
                                  #  add --no-deps to skip them)
npx playwright test --ui                                      # debug interactively
npx playwright show-report                                    # last HTML report

# E2E against an already running app or a remote URL (no webServer)
BASE_URL=http://localhost:5173 npm run test:e2e
BASE_URL=https://<app>-staging.<subdomain>.workers.dev \
  E2E_ADMIN_USERNAME=... E2E_ADMIN_PIN=... npm run test:e2e

# Smoke against any URL (read-only, safe for production)
BASE_URL=https://<app>-staging.<subdomain>.workers.dev npm run test:smoke
BASE_URL=https://<app>.<subdomain>.workers.dev E2E_ENV=production \
  EXPECTED_VERSION=<git sha> npm run test:smoke
```

On Windows PowerShell, set variables with `$env:BASE_URL="https://..."; npm run test:smoke`.

Environment variables read by the harness (`e2e/helpers/env.ts`):

| Variable | Meaning | Default |
|---|---|---|
| `BASE_URL` | Target under test | `http://localhost:5173` |
| `E2E_ENV` | `local`, `staging` or `production`. `production` makes write specs skip. | Derived from the URL. Any non-local host without "staging" counts as production (fail safe). |
| `EXPECTED_VERSION` | Git SHA that `/api/health` must report (short or full) | Not checked |
| `E2E_PORT` | Port of the app Playwright starts | 5173 locally, 4173 when `CI` is set |
| `E2E_ADMIN_USERNAME` / `E2E_ADMIN_PIN` | Admin test account | Local target: seed `admin` / `123456`. Remote: unset, so admin specs skip with a reason |
| `E2E_LEARNER_USERNAME` / `E2E_LEARNER_PIN` | Learner test account | Local target: seed `learner` / `1234`. Remote: unset, so learner specs skip with a reason |
| `LAYOUT_SCREENSHOT_DIR` | Folder where `e2e/layout.spec.ts` saves a screenshot of every page at 375 px and 200% text (`mobile-chromium` only) | Unset: no screenshots |

npm scripts (`package.json`, owned by devops):

| Script | Runs |
|---|---|
| `npm run test:e2e` | `playwright test --project=desktop-chromium --project=mobile-chromium --project=tablet-chromium`: every spec in `e2e/`, including the smoke specs, on all three viewports. Playwright adds the `local-d1` project first and the `zero-admin` project last (see [Test projects](#test-projects)) |
| `npm run test:smoke` | `playwright test --project=smoke --grep @smoke`: only `e2e/smoke/**` tests tagged `@smoke`, desktop Chromium, 2 retries |
| `npm run e2e:install` | Installs Playwright Chromium (once per machine) |

When `BASE_URL` is set, `playwright.config.ts` does not start a `webServer`. When it is unset,
Playwright runs `npm run db:migrate:local && npm run db:seed:local` and then starts `npm run dev`
on port 5173 locally, or `vite preview` of the build on port 4173 when `CI` is set (run
`npm run build` first). With `CI` set it first runs `node scripts/ensure-dev-vars.mjs --build`
(TASK-0040): it creates `.dev.vars` if missing and copies it into the build's Worker folder
(`dist/<worker>/`) when the build was made before `.dev.vars` existed. So `npm run build` then
`CI=1 npm run test:e2e` works in a fresh worktree, without 500s for a missing `PIN_PEPPER`. Locally an already running server on that port is reused, and then the
seed does not run: run `npm run db:seed:local` yourself, or pick another `E2E_PORT`.

On local targets the `extraHTTPHeaders` fixture in `e2e/fixtures.ts` gives each test its own
random `CF-Connecting-IP` (from the 198.18.0.0/15 test range). Without it the whole suite would
share one client and lock itself out after 20 failed sign-ins (ENH-0003). It is never sent to
staging or production.

### Test projects

| Project | Runs | When |
|---|---|---|
| `local-d1` | `e2e/local-d1.setup.ts` (the seed admin and learner can sign in, local only) and the unit tests in `e2e/helpers/*.test.ts` | First. The three device projects depend on it |
| `desktop-chromium`, `mobile-chromium`, `tablet-chromium` | Every spec in `e2e/` except `setup-redeem.spec.ts` and `helpers/` | In parallel, after `local-d1` |
| `zero-admin` | `e2e/setup-redeem.spec.ts` only, desktop Chromium, one worker, serial | Last: it is the `teardown` of `local-d1`, so Playwright starts it only when all three device projects have finished |
| `smoke` | `e2e/smoke/**` tagged `@smoke` | Only with `npm run test:smoke` |

Why (BUG-0004, BUG-0011, TASK-0019): the setup redeem spec deletes every local admin for a
moment, and that also deletes the admin's sessions. While it ran next to the other specs,
admin specs failed to sign in or lost their session mid-test. Now nothing else runs during that
window, so the admin specs need no retries or sign-in waits. A failing `zero-admin` test does not
skip the other projects (teardown), and a failing `local-d1` check skips them (the seed is
broken, so they would all fail anyway).

Running one file with `--project=...` also runs `local-d1` and `zero-admin` (Playwright does
not filter dependencies by file). Add `--no-deps` to skip them, or run
`npx playwright test --project=zero-admin` for the redeem spec alone.

### Harness layout

```
e2e/
  fixtures.ts        # import { test, expect } from here: baseURL fallback, pageErrors, gotoApp(),
                     #   cspViolations, random CF-Connecting-IP on local targets
  helpers/env.ts     # BASE_URL, target detection, credentials (seed accounts locally), uniqueUsername()
  helpers/api.ts     # postJson/patchJson/deleteJson with JSON + Origin headers, errorCode()
  helpers/auth.ts    # LABELS (en + nb), loginViaApi/loginViaUi/logout/requireCredentials/
                     #   loginAsAdmin/loginAsLearner
  helpers/a11y.ts    # expectNoA11yViolations(page): axe gate, see section 8
  helpers/security.ts  # security header expectations (TASK-0008)
  helpers/local-d1.ts  # local D1 fixture: localD1(sql), createLocalSetupCode(purpose, {beforeSql}),
                       #   resetLocalToSeed(). Always `wrangler d1 execute --local`, one call per
                       #   step, retried with backoff on SQLITE_BUSY (5 tries, about 5 s);
                       #   throws on a non-local target. Unit tests: helpers/local-d1.test.ts
  helpers/setup-page.ts  # /setup texts (en + nb) and fillSetup(), for both setup specs
  local-d1.setup.ts  # `local-d1` project: the seed accounts can sign in (see Test projects)
  auth.spec.ts       # sign in and out, wrong PIN, keyboard, cookie flags, CSRF (ENH-0002)
  setup.spec.ts      # /setup page en/nb, a11y, form checks; wrong codes local only (TASK-0013)
  setup-redeem.spec.ts  # bootstrap and recovery redeem, local only, `zero-admin` project
                        #   (TASK-0013, TASK-0010), see "The setup redeem spec" below
  home.spec.ts       # home page en/nb: greeting, "No games yet", error + "Try again", Admin link,
                     #   375 px, keyboard, a11y (ENH-0004)
  language.spec.ts   # Settings language picker, stored language wins, PATCH /api/me (ENH-0005)
  admin-users.spec.ts  # admin console en/nb: list and create users, form checks, 400/409 API,
                       #   learner and signed-out access, 375 px, keyboard, a11y (ENH-0007);
                       #   see "The admin console spec" below
  apps.spec.ts       # /api/apps auth and APP_NOT_FOUND, /apps/<unknown> "not found" page (TASK-0007)
  lockout.spec.ts    # "Too many tries" after 5 wrong PINs, local only (ENH-0003)
  i18n.spec.ts       # language detection, switcher, lang cookie (ENH-0001)
  csp.spec.ts        # proves the cspViolations fixture catches a blocked inline script (TASK-0008)
  routing.spec.ts    # SPA fallback and API 404 contract
  a11y.spec.ts       # axe scan: login page, login with errors, home page
  home-new.spec.ts   # "New!" until a round is finished, also a 0-XP round (ENH-0026)
  session-ended.spec.ts  # ended session -> /login with "Please sign in first." (BUG-0009)
  layout.spec.ts     # 320/375 px, 100%/200% text: no overlap, no sideways scroll
                     #   (BUG-0010, BUG-0006, BUG-0007); LAYOUT_SCREENSHOT_DIR saves shots
  mascot.spec.ts     # Otto en/nb: sign-in wave, "help" after a wrong PIN, home greeting,
                     #   reduced motion, 200% text at 375 px (ENH-0022, ENH-0028)
  smoke/smoke.spec.ts  # @smoke: `/` loads, heading, /api/health + TODO list of smoke checks to add
  smoke/login-page.spec.ts       # @smoke: login page en/nb, /api/me 401, CSRF 403 (TASK-0016)
  smoke/security-headers.spec.ts # @smoke: security headers (TASK-0008)
  smoke/https-redirect.spec.ts   # @smoke: http -> https (BUG-0002), skips on local targets
```

Spec conventions:

- Import `test` and `expect` from `e2e/fixtures.ts`.
- Use relative paths (`/`, `/api/health`), never hard-coded hosts.
- Select elements by role and accessible name (`getByRole`, `getByLabel`), matching en **and** nb
  where the text is visible (`/sign in|logg inn/i`). Use `data-testid` only for non-semantic
  elements such as clock hands.
- Sign in with `loginViaApi` unless the spec is about the login UI.
- No fixed sleeps. Use web-first assertions (`await expect(locator).toBeVisible()`).
- Each test is independent and can run in parallel. No ordering between files.

### The setup redeem spec

`e2e/setup-redeem.spec.ts` has one block, "redeem a setup code (local D1)". It writes to the local
D1 directly, so it runs only on local targets, only in the `zero-admin` project (after every other
project, see [Test projects](#test-projects)), and in serial mode. Its timeout is **120 s** per
test, because each wrangler call can take up to 50 s on a busy Windows machine (about 4 s on a
quiet one). Every step does its D1 changes in **one** wrangler call, and a call that hits
`SQLITE_BUSY` is tried again with backoff (BUG-0004).

`beforeAll` and `afterAll` both run `resetLocalToSeed()`: in one wrangler call it deletes every
setup code and every admin, then runs the same statements as `npm run db:seed:local`. So test 1
always starts with the seed admin, whatever an earlier run or attempt left behind. The tests, in
order:

1. A bootstrap code does nothing while the seed admin exists (`400 SETUP_INVALID`).
2. Recovery (TASK-0010): a recovery code with a free username creates a new admin on `/setup`.
3. Recovery, "I forgot my PIN": that admin is signed in on an "old device"; a second browser
   redeems a new recovery code on the Norwegian page with a new PIN. The old device's session
   now gets `401`, the old PIN fails, the new PIN works, the code is used up, and the admin
   keeps the stored language (en).
4. Recovery with a kid's username gives `SETUP_INVALID`, and the kid can still sign in.
5. With **zero admins**: in one call it deletes every local admin and stores a fresh bootstrap
   code hash (`createLocalSetupCode('bootstrap', {beforeSql})`), redeems it on `/setup` in lower
   case with spaces, checks the new user is an admin, signs in with the new PIN, and checks that
   a second redeem gives `SETUP_INVALID`.

### The admin console spec

`e2e/admin-users.spec.ts` (ENH-0007) covers, in `en` and `nb`:

- an admin opens **Admin** from the home page, creates a kid, and the kid signs in;
- the form checks PIN length (grown-up 6 to 8), the repeated PIN and the username before sending;
- a taken username in any case shows "taken" and stores nothing;
- the API itself answers `400 VALIDATION` and `409 USERNAME_TAKEN`;
- a learner sees no **Admin** link, `/admin` sends them home and the API answers `403`;
  signed out, `/admin` goes to the login page and the API answers `401`;
- the page fits a 375 px phone with tap targets of at least 44 px, works with the keyboard
  only, and has no serious axe violations (also with form errors).

It writes users and sessions, so it skips on production. Locally it uses the seed accounts; on
staging the `E2E_ADMIN_*` / `E2E_LEARNER_*` accounts.

It signs in with a plain `loginViaApi` and has no extra retries: the zero-admin window of
[the setup redeem spec](#the-setup-redeem-spec) no longer overlaps it (BUG-0004, BUG-0011).

## 5. Smoke suite

**Definition:** a small set of read-only Playwright checks, tagged `@smoke`, that answer the
question "is this deployment alive and is the core of it wired up?" in under a minute against
any URL.

- Runs automatically after every staging deploy (`deploy-staging.yml`) and every production deploy
  (both through `_deploy.yml`), with `EXPECTED_VERSION` set to the deployed short SHA and `E2E_ENV`
  set to the environment. A failure fails the pipeline.
- Runs on demand: `BASE_URL=<url> npm run test:smoke`.
- Current checks:
  - `e2e/smoke/smoke.spec.ts`: `/` returns 200 HTML without uncaught errors; signed out, `/`
    goes to `/login` and shows the `SkillQuest` heading; `/api/health` returns 200 JSON
    `{status:"ok", db:"ok", version}` (version checked against `EXPECTED_VERSION` when set).
  - `e2e/smoke/login-page.spec.ts` (TASK-0016): the login page renders in en and nb (`lang`
    cookie) with a matching `<html lang>`; `GET /api/me` without a cookie gives 401
    `AUTH_REQUIRED`; a login POST with a foreign `Origin` gives 403 `FORBIDDEN`.
  - `e2e/smoke/security-headers.spec.ts` and `e2e/smoke/https-redirect.spec.ts` (TASK-0008,
    BUG-0002). The redirect check skips on local targets.
- Planned checks are kept as a TODO list at the top of `e2e/smoke/smoke.spec.ts`, linked to the
  backlog items that enable them: no third-party requests, axe scan, and on staging only, a
  learner login and opening Tell the time.
- Rules: no writes, no wrong-PIN attempts, no dependence on seed data. Anything that signs in is
  staging-only.

## 6. Regression approach

- **Every bug fix ships with a test** at the lowest level that reproduces it, named with the bug ID
  (e.g. `it('BUG-0012: halv ett at 12:30', ...)`). QA does not verify a fix without it.
- **On every PR (CI):** lint, all Vitest suites, the full Playwright e2e suite against the local app
  on all projects, split into 3 parallel shards (`E2E shard n/3`, aggregated by the `E2E` check;
  TASK-0061). Must be green to merge.
- **On every merge to `main`:** deploy to staging, then smoke. QA verifies the `in-test` items on
  staging against their acceptance criteria.
- **Before each production release (sprint regression):** full e2e against staging
  (`BASE_URL=<staging> npm run test:e2e`), exploratory charters for the changed areas, and the
  non-functional checks in section 8. Results go into a test report with a GO/NO-GO verdict.
- **After a production deploy:** smoke against production with `E2E_ENV=production`.
- Flaky tests are quarantined only with a backlog item (`test.fixme` plus the ID). A flaky test
  is a bug, at S3 by default.

## 7. Devices and browsers

The users are kids on **tablets and phones**, so mobile viewports and touch are first class.

| Playwright project | Device | Why |
|---|---|---|
| `desktop-chromium` | Desktop Chrome, 1280x720 | Admin (parent) on a laptop |
| `mobile-chromium` | Pixel 7 (Chromium, 412x915, touch) | Kid on a phone |
| `tablet-chromium` | Chromium with an iPad-sized viewport 820x1180, `hasTouch: true`, `isMobile: true` | Kid on a tablet |
| `smoke` | Desktop Chrome, only `e2e/smoke/**` tagged `@smoke` | Post-deploy and on-demand smoke |

`test:e2e` runs the first three projects and `test:smoke` runs `smoke`. Chromium only in CI to
stay fast and free. WebKit (Safari on
iPad/iPhone) is likely in this family, so QA runs a **manual WebKit/iOS pass** during the sprint
regression, and we may add a `webkit` project later if Safari bugs show up.

Exploratory checks on every regression: 375px width with no horizontal scroll; touch targets
≥ 44x44 px; portrait and landscape on a tablet; text zoom at 200%; a slow 3G profile (loading
states, no double submit); offline or API errors (friendly translated error with "Try again").

## 8. Accessibility and other non-functional checks

- **Automated a11y:** axe through `@axe-core/playwright` on every page in the e2e suite (login,
  request account, landing, settings, admin, game), on desktop and mobile. The gate is **no
  `serious` or `critical` violations** for WCAG 2.1 A/AA tags. The helper is
  `e2e/helpers/a11y.ts`, used by `e2e/a11y.spec.ts` (today: the login page, the login page with
  validation errors, and the signed-in home page) and by `e2e/i18n.spec.ts` (Norwegian page):

  ```ts
  import AxeBuilder from '@axe-core/playwright';
  import { expect, type Page } from '@playwright/test';

  export async function expectNoA11yViolations(page: Page): Promise<void> {
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(blocking.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  }
  ```

- **Manual a11y:** keyboard-only through every flow (visible focus, logical order, no traps);
  `<html lang>` matches the UI language; the clock has a text alternative; feedback does not rely
  on colour alone (a correct or wrong answer also has an icon or text); screen reader spot check
  (NVDA or VoiceOver) on login and one game round.
- **Performance:** Lighthouse (mobile preset) on the staging login and landing pages each sprint
  regression. Target performance ≥ 90 and accessibility ≥ 95. Watch Worker CPU time for login
  (10 ms free-tier budget, PBKDF2).
- **Security:** `curl -sI <url>` for HTTPS and the headers from architecture section 6 (CSP,
  HSTS, nosniff, Referrer-Policy, frame-ancestors); no third-party requests (DevTools / Playwright
  request log); cookie flags; the authz matrix (section 2.3).
- **Links:** no broken internal links or assets (Playwright request log has no 4xx/5xx).

## 9. Severity rules

| Severity | Meaning | Examples for this product |
|---|---|---|
| **S1** | Blocks core use, data loss, security hole, or site down | Cannot log in; a learner can reach admin APIs; a plain PIN is stored or logged; rate limiting bypassable; a user's progress is wiped; `/api/health` down on production |
| **S2** | Major feature broken, no workaround | Tell the time marks wrong answers as correct (or the reverse); an admin cannot approve requests; nb UI shows missing keys on a main screen; the game is unusable on a phone viewport |
| **S3** | Broken with a workaround, or a minor feature | Language switch needs a reload; a wrong nb wording in an edge case (e.g. 12:30); XP shown stale until refresh; a flaky test |
| **S4** | Cosmetic | Misaligned icon, a typo, slightly small spacing |

- Add `--regression` when it worked before.
- Release gate: **NO-GO** while any S1 or S2 is open against the release; S3/S4 do not block on their own.
- Filing: one finding per item, with reproduction steps, environment and expected vs actual:

  ```bash
  py -3 scripts/backlog.py new bug "<symptom, not cause>" --severity S2 --component <area> \
    --by qa-engineer --env staging --body-file <repro.md>
  ```

  Check `py -3 scripts/backlog.py list --status open` first and add a note to an existing item instead
  of filing a duplicate. (`python3` on non-Windows machines.)

## 10. Test reports

- Written for every run that matters: an item verification batch, the sprint regression, and a
  release smoke.
- File: `team/test-reports/YYYY-MM-DD-sprint-NN-<scope>.md`, copied from
  `team/templates/test-report.md`, e.g. `team/test-reports/2026-11-26-sprint-00-walking-skeleton.md`.
- Must include: the exact commands, the environment URL, the commit SHA (also cross-checked against
  `/api/health` `version`), pass/fail/skip counts per suite, acceptance results per item, exploratory
  notes, non-functional results, failures linked to bug IDs, and a clear **verdict: GO / NO-GO**.
- The verdict follows section 9. Under the release policy, a GO with no open S1/S2 allows an
  automatic production release (except the first release, which needs the human's "go").
- Verification outcome per item: pass, then `set <ID> status=done`; fail, then `note <ID> "<repro>"`
  and `set <ID> status=in-progress`.

# Test report — sprint regression (review) — sprint 01

| | |
|---|---|
| Date | 2026-11-28 18:30 |
| Tester | qa-engineer |
| Environment | local production build (`npm run build` + `vite preview`, `CI=1`, seeded local D1); staging — https://skillquest-staging.eikeli.workers.dev (`/api/health` version `af1ab13`, db ok); production (read-only) — https://skillquest.eikeli.workers.dev (`/api/health` version `869d343` = tag `v0.5.0`, db ok) |
| Commit | `af1ab13` on `main`. `git diff 869d343 af1ab13 -- src e2e wrangler.jsonc package.json playwright.config.ts` is empty, and local, staging and production all serve the same bundle `/assets/index-BQzsvVRE.js`, so the three targets run the same app code |
| Items under test | Sprint-1 scope: ENH-0002 sign-in, ENH-0003 lockout, ENH-0007 admin create/list, ENH-0005 language setting, TASK-0010/TASK-0013 setup and recovery, ENH-0004 home, ENH-0010 Tell the time (prototype, levels 1–3) |
| **Verdict** | **GO** (open S1: 0, open S2: 0) |

## Summary
The full sprint-1 regression is green. Vitest has 676/676, the script tests 40/40, and the full e2e
(CI=1, three viewports, against the local production build) has 263 passed, 0 failed and 0 flaky.
Smoke passed 11/11 on staging and 11/11 on production. a11y, CSP and routing passed on both remote
environments, and the exploratory pass over every sprint-1 feature found no new defects. No new
backlog items were filed. Open bugs: **S1 0, S2 0, S3 5, S4 3**. v0.5.0 on production is fine to
keep, and the sprint is fit for review.

## Automated results
| Suite | Command | Passed | Failed | Skipped | Duration |
|---|---|---|---|---|---|
| Unit / component / integration | `npx vitest run` (as part of `npm test`) | 676 (48 files) | 0 | 0 | 24 s |
| Script tests | `npm run test:scripts` | 40 | 0 | 0 | 24 s |
| Lint | `npx eslint . --ignore-pattern ".claude/**"`; `npx prettier --check .` | clean | 0 | – | – |
| E2E, local production build, 3 projects | `npm run build`, then `CI=1 npx playwright test --project=desktop-chromium --project=mobile-chromium --project=tablet-chromium` | 263 | 0 (0 flaky) | 19 | 3.5 min |
| Smoke, staging | `BASE_URL=https://skillquest-staging.eikeli.workers.dev E2E_ENV=staging EXPECTED_VERSION=af1ab13 npx playwright test --project=smoke --grep @smoke` | 11 | 0 | 0 | 10 s |
| Smoke, production (read-only) | `BASE_URL=https://skillquest.eikeli.workers.dev E2E_ENV=production EXPECTED_VERSION=869d343 npx playwright test --project=smoke --grep @smoke` | 11 | 0 | 0 | 6 s |
| a11y + CSP + routing, staging | `BASE_URL=<staging> npx playwright test e2e/a11y.spec.ts e2e/csp.spec.ts e2e/routing.spec.ts --project=desktop-chromium --project=mobile-chromium` | 10 | 0 | 2 | 14 s |
| a11y + CSP + routing, production | same with `BASE_URL=<production>` (production target: the signed-in test skips) | 10 | 0 | 2 | 22 s |
| Exploratory script (local build) | scratch Playwright script (not committed) run under the CI webServer on port 4173 | 77 observations | 0 defects | – | 1 min |

E2E skips, all expected: `setup.spec.ts` 10 (the redeem block runs in `desktop-chromium` only),
`smoke/https-redirect.spec.ts` 6 (skips on local targets), `auth.spec.ts` 3 (one wrong-PIN test per
project, run in en only). Remote skips: the signed-in a11y test (no staging QA credentials without
`.env`; skips by design on production).

With `.claude/worktrees/` on disk, a bare `npm run lint` reports 328 ESLint errors. They all come
from the agent worktrees (known as TASK-0021). Excluding `.claude/**`, lint is clean.

## Acceptance verification (regression of the sprint-1 features)
| Item | Criterion (regression) | Result | Evidence / note |
|---|---|---|---|
| ENH-0002 sign-in | Sign in, reload, sign out in en/nb; wrong PIN and unknown user give the same message; cookie flags; CSRF 403 | PASS | `auth.spec.ts` on 3 projects; exploratory: identical "Wrong username or PIN. Try again." for wrong PIN and unknown user; `" LEARNER "` (spaces, caps) signs in; keyboard-only sign-in lands on `/`; offline shows "Can't reach SkillQuest. Check your internet connection and try again."; smoke CSRF 403 + `/api/me` 401 on staging and production |
| ENH-0002 input checks | Bad usernames and PINs are caught before sending | PASS | `æøå` username, PIN `abcd`, `12 34` and `12🙂4`: no request sent, a translated hint is shown. 200-char username and 9-digit PIN are cut by `maxlength` (20 / 8) and get the normal wrong-PIN message |
| ENH-0003 lockout | 6th try after 5 wrong PINs shows "Too many tries", in nb too | PASS (local only) | `lockout.spec.ts`; exploratory nb: tries 1–5 `401 Feil brukernavn eller PIN-kode. Prøv igjen.`, tries 6–7 `429 For mange forsøk. Vent 15 minutter og prøv igjen.`; `<html lang="nb">`; axe 0. Not run remotely, by rule |
| ENH-0007 admin create/list | Create a kid who can sign in; form checks; taken username in any case; learner/anon denied; 375 px | PASS | `admin-users.spec.ts` 3 projects; exploratory at 375 px touch: `Ærlig`, `ab` rejected with the username rule; `LEARNER` gives "That username is taken. Pick another one."; kid PIN `123` and grown-up PIN `1234` rejected; slow network (2 s) + double tap on Create sends 1 POST; list sorted by username (SQLite order); `/api/admin/users` has no hash/PIN; no horizontal scroll; axe 0; signed out `/api/admin/users` 401 on staging and production |
| ENH-0005 language | Picking Norsk switches at once, is stored, wins on another device | PASS | `language.spec.ts`; exploratory: `/settings` Norsk → `lang=nb` without reload, "Lagret. SkillQuest er nå på norsk (bokmål).", reload keeps nb, a new en-US browser signs in to nb |
| TASK-0013 / TASK-0010 setup and recovery | `/setup` en/nb, "Forgot your PIN?" line, bad codes refused, bootstrap/recovery redeem | PASS | `setup.spec.ts` (redeem block local only); exploratory: en/nb page text complete and translated, a code with `ÆØÅ` gives the format message "The code has 12 letters and numbers…" / "Koden har 12 bokstaver og tall…", axe 0 in both |
| ENH-0004 home | Greeting, game card, error + "Try again", 320/375 px, signed-out redirect | PASS | `home.spec.ts`; exploratory: nb home "Hei, <kid>!", card "Lær klokka … Nytt!"; with `/api/apps` failing: "Vi får ikke kontakt med SkillQuest. Sjekk internettet." + "Prøv igjen" (keyboard Enter reloads the card); no h-scroll at 320 and 1280; signed out `/`, `/admin`, `/settings`, `/apps/tell-time` all go to `/login` |
| ENH-0010 Tell the time | Round of 10 at the kid's level, right/wrong feedback with the right answer, result + XP, home updated | PASS (local); production read-only | `tell-time.spec.ts` 3 projects; exploratory phone 375 px and tablet landscape 1180×820: a new kid gets level 1 (whole hours only), hour hand proportional for all 20 questions, a double tap on an option counts once, "You got 6 of 10 / +60 XP" and "1 of 10 / +10 XP" match the card's XP (0 → 60 → 70); slow network + double tap on "See my result" sends 1 POST; results POST offline shows "We couldn't save your result." + "Try again"; Back mid-round goes home; axe 0. Production: same bundle as local, health ok, signed-out game API 401. **ENH-0010 status not changed** (stays in-test until the stakeholder confirms a kid has played it on production) |

## Exploratory testing
- Charters covered: sign-in edge cases (unicode/æøå, long, emoji, spaces, case), keyboard-only,
  slow network + double submit, offline; nb lockout; admin console at 375 px touch with bad input,
  taken names, slow double submit, data leak check; language switch and cross-device; recovery page
  en/nb with a unicode code; home error state and 320 px; Tell the time on a phone and a tablet in landscape,
  double taps, slow and offline result save, Back mid-round; signed-out routes.
- Observations (no defects):
  - Sign in and Create are not disabled while a request is in flight. A double tap still sends only
    one request, so there is no user impact. No item filed.
  - The only console errors were the expected `401` (`/api/me` signed out), `409` (taken
    username) and `ERR_INTERNET_DISCONNECTED` (forced offline). There were no uncaught page errors.
  - Test-env quirk, not a product issue: on this machine `vite preview` on port 4190 answered every
    request with Miniflare "TypeError: fetch failed", while port 4173 worked. The exploratory run used 4173.

## Non-functional
| Check | Tool | Result |
|---|---|---|
| Accessibility | axe (`@axe-core/playwright`, WCAG 2.1 A/AA) | 0 serious/critical: e2e a11y on 3 projects; staging and production login + login-with-errors (desktop + mobile); exploratory login lockout (nb), admin 375 px, home nb, `/setup` en/nb, game result screens |
| Performance | Lighthouse | **Not run.** Lighthouse is not installed on this machine (TASK-0027 would add it to CI) |
| Security headers / HTTPS | `curl -sI` + smoke `security-headers` / `https-redirect` | Staging and production: CSP `default-src 'self'` … `frame-ancestors 'none'`, HSTS 1 y + includeSubDomains, nosniff, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, Permissions-Policy, COOP; http → 301 https |
| CSP | `e2e/csp.spec.ts` + fixture in every spec | Inline script blocked and reported on staging, production and the local build; 0 unexpected violations in the full e2e |
| Broken links / assets | e2e request logs, curl | No 4xx/5xx on app assets. `favicon.ico` still returns HTML on both environments (BUG-0003, S4, open) |
| Authz (signed out) | curl | `/api/apps`, `/api/admin/users` 401 on staging and production |

## Open bugs by severity
`py -3 scripts/backlog.py list --status open`, 2026-11-28 18:28:

| Severity | Count | IDs |
|---|---|---|
| S1 | 0 | – |
| S2 | 0 | – |
| S3 | 5 | BUG-0004, BUG-0006, BUG-0007, BUG-0009, BUG-0010 |
| S4 | 3 | BUG-0003, BUG-0005, BUG-0008 |

## Findings filed
| ID | Type | Severity/Value | Title |
|---|---|---|---|
| none | | | No new defects. The things seen are already tracked (BUG-0003 favicon, TASK-0021 lint with worktrees) |

## Risks / not tested
- Signed-in flows on **staging** were not run: the staging QA PINs are in `.env`, which this run
  could not read (TASK-0028). They were verified on the local production build, which has the same
  code and bundle as staging and production.
- Production is read-only by rule: no sign-in, so no game round was played there. ENH-0010 needs
  the stakeholder's confirmation.
- Lighthouse was not run (not installed; TASK-0027). The manual WebKit/iOS pass was not run
  (no Safari device here), so it is covered only by the stakeholder's iPhone test on staging.
- The 200 % text-zoom issues are already open (BUG-0006, BUG-0007) and were not retested.

## Verdict
**GO.** There are no open S1/S2 bugs, every automated suite is green, and no regression was found
in any sprint-1 feature. v0.5.0 can stay on production. ENH-0010 stays `in-test`.

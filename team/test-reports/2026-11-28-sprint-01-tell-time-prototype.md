# Test report — Tell the time prototype (ENH-0010 slice) + TASK-0010 AC6 — sprint 01

| | |
|---|---|
| Date | 2026-11-28 09:35 |
| Tester | qa-engineer |
| Environment | staging — https://skillquest-staging.eikeli.workers.dev (`/api/health` version `3c31e88`, Deploy staging run 46125162130 success); local dev (`vite dev`, seeded local D1, `PREVIEW_APPS=tell-time`) for signed-in flows; production read-only — https://skillquest.eikeli.workers.dev (`/api/health` `9524926`) |
| Commit | `a55119b` on `main`. `git diff 1f98144 a55119b -- src e2e wrangler.jsonc` is empty, so staging (`3c31e88`) and local ran the same app code as the merge |
| Items under test | ENH-0010 (sprint-1 prototype slice: levels 1–3), TASK-0010 (AC6 only) |
| **Verdict** | **GO** for releasing the prototype slice to production (no open S1/S2) |

## Summary
The prototype slice of "Tell the time" works: card → `/apps/tell-time` → round of 10 → right/wrong
feedback → "You got N of 10" → home shows the new level/XP, in en and nb, on 320/375/820/1280 px,
keyboard-only, axe clean, no CSP violations. The server ignores any client-claimed score: forged
`score`/`xp`/`correct`/`level` fields are ignored, the server recounts from the answers, and a round
never earns more than 100 XP. Malformed payloads give 400 `VALIDATION`, CSRF gives 403. No S1/S2 found.
TASK-0010 AC6 (runbook) now passes.

**Limitation.** The staging QA PINs are in `.env`, and this run was not allowed to read it, so the
signed-in criteria were verified on local dev with the seed learner, not on staging. Staging got
smoke, CSP, routing, headers and signed-out API checks. The stakeholder played it signed in on staging
(PC + iPhone, sprint-01 log). The code is identical (see Commit). TASK-0028 (QA accounts as CI secrets) would close this gap.

## Automated results
| Suite | Command | Passed | Failed | Skipped | Duration |
|---|---|---|---|---|---|
| Unit/component/integration (scope) | `npx vitest run src/apps/tell-time src/worker/routes/apps-preview.test.ts src/apps/registry.test.ts` + `npx vitest run src/client/i18n` (parity) | 142 | 0 | 0 | 18 s |
| E2E local (3 projects) | `E2E_PORT=5391 npx playwright test e2e/tell-time.spec.ts e2e/home.spec.ts e2e/apps.spec.ts e2e/a11y.spec.ts e2e/csp.spec.ts --project=desktop-chromium --project=mobile-chromium --project=tablet-chromium` | 57 | 0 | 3 (csp: the Vite dev server sends no CSP, by design) | 3.2 min |
| E2E staging (mobile) | `BASE_URL=https://skillquest-staging.eikeli.workers.dev E2E_ENV=staging npx playwright test e2e/csp.spec.ts e2e/routing.spec.ts e2e/tell-time.spec.ts --project=mobile-chromium` | 3 | 0 | 2 (tell-time: no learner credentials without `.env`) | 5 s |
| Smoke staging | `BASE_URL=https://skillquest-staging.eikeli.workers.dev E2E_ENV=staging EXPECTED_VERSION=3c31e88 npm run test:smoke` | 11 | 0 | 0 | 10 s |
| API forgery probe | scratch script: login as seed learner, POST `/api/apps/tell-time/results` with forged and malformed bodies (local); signed-out probes on staging and production | 26 | 0 | 0 | 2 s |
| Exploratory script | scratch Playwright: en 375 px touch, nb 320 px, en 1280 px; full round keyboard-only; axe on question, feedback and result | 3 rounds | 0 | 0 | 1 min |

## Acceptance verification (prototype slice)
| Item | Criterion | Result | Evidence / note |
|---|---|---|---|
| ENH-0010 | Tap card → `/apps/tell-time`, round of 10 at current level | PASS (local) | e2e tell-time on 3 projects; card name "Tell the time Read the clock and pick the right time. Level 3 470 XP Play" / "Lær klokka … Nivå 3 … Spill". "Spørsmål N av 10" counter |
| ENH-0010 | Clock: 12 numbers, hour + minute hand, hour hand proportional; 4 different options, one right | PASS | SVG text 1–12; hour angle = `(h%12)*30 + m*0.5` for all 30 questions seen (e.g. 10:30 → 315, 12:30 → 15, 6:45 → 202.5); 4 distinct options every time; `clock.test.ts` |
| ENH-0010 | L1 whole, L2 + half, L3 + quarters; plausible wrong options | PASS for L1–3 | `questions.test.ts` (seeded); observed only :00/:15/:30/:45 at level 3; distractors are ±1 h and swapped hands (3:00 → "quarter past twelve"). L4–L5 not playable (`MAX_PLAYABLE_LEVEL=3`), sprint 2 |
| ENH-0010 | en/nb wording for L1–3 times | PASS | `wording.test.ts` (incl. all 720 non-empty and unique per locale); seen: "half past seven", "quarter past twelve", "kvart på elleve", "kvart over ni" |
| ENH-0010 | Right → green, wrong → red + right shown, icon + text, Next | PASS | Status text "Right!" / "Not quite. The right answer is: three o'clock" / "Riktig!"; classes `tt-option--right/--wrong`; a second pick after answering changes nothing (buttons disabled) |
| ENH-0010 | POST results; server re-checks, bounded XP; "You got N of 10"; home updated | PASS | Result text matched the right answers, XP on the card went up by exactly 10 × right (470 → 480 → 500 → 510). Forgery: all-wrong answers plus `score:10, correct:10, xp:9999, xpAwarded:9999, level:5` → `xpAwarded:0`, level unchanged; all right → 100 (max). 9/11/100 answers, h 0/13, m 60/7.5, ms −1/600001, string h, missing chosen, null/{} → 400 `VALIDATION`; text/plain and foreign Origin → 403; signed out → 401 (staging + production) |
| ENH-0010 | Clock named "Analog clock" without the time; real buttons, keyboard, ≥ 44 px, 375 px no h-scroll | PASS | aria-label "Analog clock" / "Analog klokke"; whole round played with focus + Enter; all options ≥ 44×44; scrollWidth = clientWidth at 320/375/1280. BUG-0010 (title overlap on phone, S3) still open, not a blocker |
| ENH-0010 | All text from `app.tell-time` (en + nb, parity) | PASS | `src/client/i18n` parity tests 32/32 |
| ENH-0010 | Preview flag: hidden on production until go | PASS (config) | `wrangler.jsonc` production `PREVIEW_APPS: ""`; `apps-preview.test.ts` green. **Releasing needs devops to turn the flag on for production** (ENH-0010 remaining scope "Turn on for production", ENH-0029) |
| TASK-0010 | AC6 runbook "Reset a forgotten admin PIN" and "Rotate PIN_PEPPER" use the recovery flow; rotation step 1 needs no signed-in admin | PASS | `docs/runbook.md`: rotation step 1 is only the rotation, step 2 recovery code via `admin-access.yml`, "No admin session is needed before the rotation"; "Reset a forgotten PIN → For an admin" uses the workflow; "no designed recovery path yet" gone; Limits no longer "planned"; step 5 "Save and sign in" / "Lagre og logg inn"; "Login is rate-limited" step 2 points to the recovery code; "Known risks" section present |

## Exploratory testing
- Charters covered: forged/malformed results API; keyboard-only round; double pick after answering;
  phone 320/375 px touch in nb; desktop; axe on question, feedback and result screens; CSP/page errors.
- Observations:
  - Results are client-reported, so a crafted request still gets 100 XP per round with any times
    (also times outside the kid's level) and no rate limit. Known, already tracked as ENH-0024 and
    the tech-lead note for ENH-0012. Not a release blocker for a fun-XP prototype.
  - 0 CSP violations and 0 page errors in all runs.

## Non-functional
| Check | Tool | Result |
|---|---|---|
| Accessibility | axe (`@axe-core/playwright`, WCAG 2.1 A/AA) | 0 violations: question, feedback, result (en 375/1280, nb 320/375); e2e a11y + tell-time 375 px green |
| Performance | Lighthouse | Not run (time-boxed release check; TASK-0027) |
| Security headers / HTTPS | `curl -I` on staging `/apps/tell-time`, smoke | CSP `default-src 'self'`, `frame-ancestors 'none'`; HSTS 1 y; nosniff; `X-Frame-Options: DENY`; `Referrer-Policy: no-referrer`; Permissions-Policy; http → 301 https |

## Findings filed
| ID | Type | Severity/Value | Title |
|---|---|---|---|
| none | | | (BUG-0010 S3 and ENH-0024 already open) |

## Verdict
**GO** for the production release of the prototype slice. Open S1/S2: none. Before or straight after the
release, devops must set production `PREVIEW_APPS` to `tell-time` and run the production smoke plus
a check that `GET /api/apps` lists `tell-time` for a signed-in kid.
ENH-0010 stays `in-test`: its remaining scope (levels 4–5 playable, production turn-on, CHANGELOG and
user guide) is still part of the item and not split out. The all-720 wording test and the nb e2e round
from that list already exist and pass.
TASK-0010: AC6 PASS → `done`.

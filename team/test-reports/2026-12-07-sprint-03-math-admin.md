# Test report: Math (ENH-0015) and admin edit/delete (ENH-0008), sprint 03

| | |
|---|---|
| Date | 2026-12-07 11:15 |
| Tester | qa-engineer |
| Environment | staging https://skillquest-staging.eikeli.workers.dev, checked through CI only: the sandbox proxy refuses this host (HTTP 403 `connect_rejected`) and the sandbox has no staging QA credentials. Signed-in checks ran on a local `CI=1` build (`vite preview`, `E2E_PORT=4420`, `CLOUDFLARE_DEV_REGISTRY_PATH=/tmp/cf-reg-4420`, Chromium 1243 linked as 1255 through `PLAYWRIGHT_BROWSERS_PATH`, `--trace off`) |
| Commit | `a351bf1` on main. Its app code is the same as `81ec226`: `a351bf1` only changes `team/sprints/sprint-03/log.md` |
| Items under test | ENH-0015, ENH-0008 |
| **Verdict** | **GO** (both items `done`). Open S1/S2: 0. New: BUG-0018 (S4), ENH-0042 (v2). Note added to BUG-0017 |

## Summary
Math works in en and nb. The 5 levels ask the right kind of questions, and scoring is decided by the server
exactly as in Tell the time. Forged results are refused and nothing is stored. Admin edit, PIN reset, unlock and
delete work, and the guards hold: last admin, self delete, cascade, and ending sessions. One small content bug:
Otto says "Let's make ten" on counting questions (BUG-0018, S4). Otto's squeezed line (BUG-0017) also shows in
Math at 375 px with 200% text.

## Automated results
| Suite | Command | Passed | Failed | Skipped | Duration |
|---|---|---|---|---|---|
| Unit/integration | main CI on `81ec226` (47803952562) and on `a351bf1` (47805375501, Lint/unit job) | 947/947 Vitest + 46/46 scripts | 0 | 0 | |
| Staging deploy + smoke | Deploy staging 47805375954 (`a351bf1`): `EXPECTED_VERSION=$(git rev-parse --short=7 HEAD)`, `BASE_URL=<staging>`, `--project=smoke --grep @smoke` | 11 (incl. `/api/health` version = `a351bf1`) | 0 | 0 | 3.7 s |
| E2E, local, item specs | `CI=1 E2E_PORT=4420 … npx playwright test e2e/math.spec.ts e2e/admin-users.spec.ts e2e/home-new.spec.ts e2e/apps.spec.ts --project=desktop-chromium --project=mobile-chromium --project=tablet-chromium --trace off` | 98 | 0 | 0 | 1.4 min |
| QA probe, local (temporary spec, not committed) | `… npx playwright test e2e/qa-probe.spec.ts --project=desktop-chromium --no-deps --workers=1` | 6 | 0 | 0 | 54 s |

## Acceptance verification
| Item | Criterion | Result | Evidence / note |
|---|---|---|---|
| ENH-0015 | Math card with "New!", opens `/apps/math` | PASS | math.spec (3 projects); "New!" disappears after a round, the card shows 104 XP |
| ENH-0015 | 10 questions, 4 buttons ≥ 44 px, no repeats, 0..20 | PASS | Probe: 5 rounds, 10 different questions each, every option 0..20 |
| ENH-0015 | Levels 1–5 | PASS | Probe set the level in local D1. L1 `4 + 1`, `1 + 9`; L2 `10 − 7`; L3 `9 + 7`, `8 + 3`; L4 `16 − 8`, `11 − 2`; L5 mix incl. `? − 8 = 5`, `7 + ? = 13`. Level up/down: shared module, unit tests (CI) |
| ENH-0015 | Wrong → answer + make-ten explanation, translated; Otto | PASS (1 S4) | "First make ten: 9 + 1 = 10. Then add the rest: 10 + 7 = 17. / 9 + 8 = 9 + 1 + 7 = 17"; L4 go-down-to-ten; L5 turn round + make ten; nb "Start på 5 og tell 2 videre: 6, 7." Otto help/cheer (e2e). **BUG-0018**: the "make ten" Otto line also shows on counting questions |
| ENH-0015 | XP, streak, stars, 300 ms, decided by the server | PASS | 10 right at 2 s → +116 XP (incl. +16 bonus), 3 stars, with `xp: 9999, stars: 3` sent and ignored. 10 taps at 100 ms → +0 XP, 0 stars. 9/10 wrong start → +104 (e2e) |
| ENH-0015 | Forged → 400, nothing stored | PASS | 400 for: 9 answers, 11, empty, repeated question, a = 25, negative result, result > 20 (e2e), op `*`, ms −1, chosen 21, a = 1.5, blank `x`, non-object body. `rounds` still 0. Not checked: questions vs. level (ENH-0042, same as tell-time) |
| ENH-0015 | 320–375 px, 200% text | PASS (cosmetic note) | e2e at 320 px 200%: no overlap, buttons ≥ 44 px. Probe at nb 375 px 200%: scrollWidth 375 = clientWidth, no overlap. Otto's line breaks mid-word (BUG-0017 note) |
| ENH-0015 | Strings en + nb (parity) | PASS | i18n parity test (CI); nb seen in the UI |
| ENH-0008 | PIN reset: sessions deleted, lock cleared, old PIN fails, new works | PASS | e2e (en/nb × 3 projects): the kid's other device gets 401, old PIN 401, new PIN signs in through the form. Probe: a reset on a locked kid → new PIN 200 straight away |
| ENH-0008 | Username/language/role edit, validation, 409 | PASS | Probe: `æøå-kid`, `ab`, `"  spaced  "` → 400; `ADMIN` (taken, other case) → 409 USERNAME_TAKEN; an uppercase new name is stored in lowercase and can sign in; language nb stored |
| ENH-0008 | Promotion needs a 6–8 digit PIN | PASS | Without a PIN 400 (e2e); with `135790` 200; an admin with a 4-digit PIN gets 400 |
| ENH-0008 | Delete: dialog, cascade, cancel | PASS | e2e: the dialog names the user, Escape/Cancel keep them, Yes → 204. Probe D1 counts sessions/app_progress/app_results 2/1/1 → 0/0/0, users row gone, the kid's device gets 401 |
| ENH-0008 | Self delete / last admin | PASS | API 409 CANNOT_DELETE_SELF and 409 LAST_ADMIN (only admin demotes self); UI shows "There must always be at least one grown-up…" in the dialog; a second admin can be demoted |
| ENH-0008 | Locked (N min) + Unlock | PASS | e2e "Locked (15 min)" → Unlock → sign-in 200. Probe: a rename removes the old `u:<name>` lock row |
| ENH-0008 | Learner 403, unknown 404 | PASS | e2e + probe (PATCH and DELETE as a learner → 403) |
| ENH-0008 | en/nb, ≥ 44 px, keyboard, focus trap, Escape | PASS | e2e keyboard + focus-trap test, 375 px tap sizes, axe on both dialogs; probe: Enter opens Edit, Escape closes, focus returns to the Edit button |

**Not verified on staging itself:** every signed-in flow above, because the host is blocked in this sandbox and
there are no `E2E_*` credentials here (TASK-0028). On staging only the deploy, the version and the signed-out
smoke are verified (through CI).

## Exploratory testing
- Charters: Math as a 7-year-old (wrong answers on every level, en/nb, keyboard only, phone with 200% text); admin rename/unicode/lock edge cases.
- Observations: "Got it"/"Skjønner!" gets the focus after a wrong answer, so Enter goes on. Level-5 explanations are 4 lines but readable. Otto's wrong-answer line rotates by question number, not by question type (BUG-0018). At 375 px with 200% text Otto's bubble and the "Skjønner!" button break words in the middle (note on BUG-0017).

## Non-functional
| Check | Tool | Result |
|---|---|---|
| Accessibility | axe (math page nb, before and after a wrong answer; admin dialogs in e2e) | No serious violations |
| Performance | build size | App chunk 4.83 kB gzip; Lighthouse not run (TASK-0027) |
| Security headers / HTTPS | staging smoke (CI) | security-headers + http→https 301: pass |

## Findings filed
| ID | Type | Severity/Value | Title |
|---|---|---|---|
| BUG-0018 | bug | S4 | Math: Otto says "Let's make ten" after a wrong answer on counting questions |
| ENH-0042 | enh | v2 | Game results are trusted only when the questions match the kid's level (math + tell-time) |
| BUG-0017 | note | S4 | Same squeeze in Math at 375 px / 200%, also on the "Skjønner!" button |

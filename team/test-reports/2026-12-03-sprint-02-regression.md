# Test report: sprint 02 regression and release candidate v0.7.0, sprint 02

| | |
|---|---|
| Date | 2026-12-03 |
| Tester | qa-engineer |
| Environment | staging https://skillquest-staging.eikeli.workers.dev (`/api/health` → `{"status":"ok","db":"ok","version":"1e2a391"}`) for signed-out checks and smoke; local `CI=1` build (`vite preview`, `E2E_PORT=4366`, own `CLOUDFLARE_DEV_REGISTRY_PATH`, fresh worktree, `node scripts/ensure-dev-vars.mjs` before the build) for signed-in checks (TASK-0028) |
| Commit | `1e2a391` on main (release candidate v0.7.0). App code is the same as `535dcdc`; `1e2a391` only changes `team/` files. Production runs v0.6.0 `9c3141b` |
| Items under test | ENH-0012, ENH-0027, TASK-0038, BUG-0016, BUG-0004, BUG-0011, TASK-0019, TASK-0040; regression of ENH-0031, ENH-0032, ENH-0013, ENH-0022, ENH-0028, BUG-0006/0007/0009/0010/0012, ENH-0026; upgrade path v2 → v3 |
| **Verdict** | **GO** for production v0.7.0 at `1e2a391`. All 8 items under test pass and are `done`. Open S1/S2: **0**. New: BUG-0017 (S4), ENH-0037 (idea). |

## Summary
Points, streaks, stars and the result screen (ENH-0012), Otto's reactions in the game (ENH-0027) and the
stakeholder's final Norwegian clock wording (TASK-0038) all work in en and nb at 375 px and 320 px, also with
200% text. Old v0.6.0 progress (data version 2) moves to version 3 with XP, level and tricky times kept. The ws
audit fix holds and CI is green. The e2e isolation work holds over 5 full runs: the setup redeem and admin specs
never needed a retry. The only flakes are the known BUG-0014 seed timeouts. Otto does not make BUG-0013 worse
(still 347 px at nb 320 px 200%). One new cosmetic issue: at 320 px with 200% text, Otto's line is squeezed to a
few letters per line (BUG-0017, S4).

## Automated results
| Suite | Command | Passed | Failed | Skipped | Duration |
|---|---|---|---|---|---|
| Unit, component, integration + scripts | main CI 47063798554 on `1e2a391` (job "Lint, typecheck, unit tests, build, audit"). I did not run `npm test` locally, to save host memory (see Risks) | 870/870 Vitest (58 files), scripts 46/46 | 0 | 0 | 51 s (Vitest) |
| Dependency audit | `npm ci && npm audit --audit-level=high` (local, `1e2a391`); CI step "Dependency audit" on 47057573061 and 47063798554 | 0 vulnerabilities; `npm ls ws` → only 8.23.1 (5×) | 0 | | |
| Build | `npm run build` | OK (main JS 142.92 kB gzip, App chunk 5.36 kB gzip) | | | |
| E2E full, local, run 4 of 5 (BUG-0004 AC3) | `CI=1 E2E_PORT=4366 CLOUDFLARE_DEV_REGISTRY_PATH=<tmp> npx playwright test --project=desktop-chromium --project=mobile-chromium --project=tablet-chromium --output <own dir>` | 355 (+1 flaky, BUG-0014) | 0 | 9 | 13.6 min |
| E2E full, local, run 5 of 5 | same, with my QA probe spec also in `e2e/` (more load) | product specs: all passed (+2 flaky, BUG-0014); probe: see below | 0 product | 9 | 28.6 min |
| E2E full, local, clean rerun of run 5 | same, probe removed | void: the host was low on memory. Browsers started failing at 0 ms after test 218, then the run was stopped. Not restarted | | | |
| E2E main CI on `1e2a391` | CI 47063798554 (desktop + mobile) | 355 (+1 flaky, BUG-0014) | 0 | 9 | 6.0 min |
| QA probe (temporary spec, not committed), 3 projects | in run 5 | 45 | 6 (3 × BUG-0013 soft overflow, known; 3 × my own badge-text check, values correct) | 0 | |
| Smoke, staging | `BASE_URL=https://skillquest-staging.eikeli.workers.dev EXPECTED_VERSION=1e2a391 npx playwright test --project=smoke --grep @smoke` | 11 | 0 | 0 | 24 s |
| E2E signed out, staging | `BASE_URL=<staging> npx playwright test layout a11y i18n routing mascot tell-time session-ended apps --project=desktop-chromium --project=mobile-chromium --no-deps --workers=1` | 46 | 0 | 50 (sign-in or local only) | 1.5 min |

BUG-0004 AC3 (5 full `CI=1` runs in a row): runs 1–3 by the developer and tech-lead, plus my runs 4 and 5.
In both of my runs `zero-admin` ran last, and `setup-redeem` 5/5, `setup` and `admin-users` passed with 0 retries.
There was no `SQLITE_BUSY` in the redeem steps. Main CI was also green on `9e055fa`, `2ef2af1`, `f6b4b0a`, `535dcdc`
and `1e2a391`. I count run 5 even though it carried my extra probe load, because it is a superset of the suite.

## Acceptance verification
| Item | Criterion | Result | Evidence / note |
|---|---|---|---|
| ENH-0012 | Streak bonus, server XP, cap | PASS | Real server, en and nb, checked against my own XP calculation: 10/10 → +116 incl. +16; 9/10 after a wrong start → +104 incl. +14; 7/10 → +72 incl. +2; 4/10 → +40; badge totals add up (116, 188, 292, 408, 448). Cap and client numbers: unit tests (CI) |
| ENH-0012 | Streak while playing | PASS | e2e ENH-0012 describe (375 px, en/nb): "3 in a row!" / "3 på rad!" from the 3rd right, Next in view |
| ENH-0012 | Stars | PASS | 10 → 3, 9 → 2, 7 → 1, 4 → 0 with "Good practice! Try again?" / "Godt øvd! Vil du prøve igjen?"; 10 fast taps → 0 stars |
| ENH-0012 | Level moments | PASS | "Level up! You are now on level 2." with the badge "Level 2, 408 XP"; the drop-back line is unchanged from ENH-0032 (e2e ENH-0032 green) |
| ENH-0012 | Summary, what's next (TL fix) | PASS | oneMore (10/10 and 9/10): only "Great round! One more like that and you reach level 2.", no `tt-goal`; stay: the level line plus "Get 9 of 10 two rounds in a row to reach level 2"; up: the goal for level 3; level 5 top round: "Great round! You are on the top level.", no `tt-goal` |
| ENH-0012 | Implausible results | PASS | 10 right taps under 300 ms → "+0 XP", 0 stars. The same time asked twice → 400: `server.test.ts`, `apps-preview.test.ts` (CI) |
| ENH-0012 | Shared pieces, a11y | PASS | One `role=img` "N of 3 stars"; axe clean on the result screen (e2e); level badge pop respects reduced motion (component tests) |
| ENH-0012 | Docs | PASS | User guide (stars, streak bonus, levelling, nb examples); CHANGELOG [Unreleased] |
| ENH-0027 | Right → cheer + line | PASS | `data-mood=cheer` and one of "Great job!/Well done!/You've got it!" (nb "Kjempebra!/Bra jobba!/Du klarte det!") next to the feedback |
| ENH-0027 | Wrong → gentle help, beside the explanation without covering it | PASS | `help` + `game.wrong.*`. Otto's row ends above "How to read it" in every case (en/nb × 375/320 × 100/200%) |
| ENH-0027 | End of round | PASS | 8+ → cheer "What a round! I'm proud of you!"; below 8 → help "Every round makes you better..."; 0 stars → only "Good practice! Try again?" (one line, not two) |
| ENH-0027 | Reduced motion | PASS | `reducedMotion: reduce` → no `mascot--animate` and computed `animation-name: none`; moods still change cheer → help. Control without reduced motion has the class |
| ENH-0027 | Screen reader: decorative, announced once | PASS | Exactly 1 live region in the game; Otto's `svg` `aria-hidden="true"`; his line appears once in the accessibility tree; feedback, Otto and explanation are inserted in **one** mutation batch (one announcement) |
| ENH-0027 | 375 px phone, buttons ≥ 44 px, Got it focused | PASS | Answer buttons 56 px at 100% text (112–181 px at 200%). Next / **Got it** focused and in view at 375×667 and 320×568, also at 200% |
| ENH-0027 | BUG-0012 clock still visible | PASS | After a wrong answer: clock 100% in view at 375×667 and 320×568 (100% text); e2e BUG-0012 tests green in all runs |
| ENH-0027 | en and nb lines (parity) | PASS | i18n parity unit test (CI); the lines are listed below for a native check |
| TASK-0038 | Stakeholder's final rule, 14 example times, in the nb UI and the explanation | PASS | 28/28 on 3 projects (table below): answer button, "Riktig svar er: …" and the explanation's rule sentence all match |
| BUG-0016 | ws override; CI audit green | PASS | `overrides.ws ^8.23.0`; audit 0; CI "Dependency audit" success on `535dcdc` and `1e2a391` |
| BUG-0004 | 5 full CI=1 runs pass | PASS | See above (runs 4 and 5) |
| BUG-0011 | No retries override or sign-in wait; passes with 0 retries | PASS | `admin-users.spec.ts` uses plain `loginViaApi`; 0 retries in both runs |
| TASK-0019 | Redeem spec never overlaps admin specs; seed restored; skips remotely | PASS | `zero-admin` is the teardown of `local-d1` and ran last; the next run's seed check passed; skipped on staging |
| TASK-0040 | Fresh worktree build + CI=1 works | PASS | webServer runs `ensure-dev-vars.mjs --build`; sign-ins work in both runs; script tests 46/46; documented in `docs/testing.md` §4 |
| Upgrade | v0.6.0 v2 row → v3 keeps XP, level, tricky times | PASS | Below |
| Regression | ENH-0031/0032, ENH-0013, ENH-0022/0028, BUG-0006/0007/0009/0010/0012, ENH-0026 | PASS | `tell-time`, `layout` (320/375, 100/200%, en/nb), `mascot`, `session-ended`, `home-new`, `a11y`, `i18n` green locally (3 projects) and signed out on staging |

### TASK-0038: nb wording seen in the UI (level 5, nb)
The final-rule examples: 3:01 ett minutt over tre · 3:07 sju minutter over tre · 3:14 fjorten minutter over tre ·
3:16 fjorten minutter på halv fire · 3:23 sju minutter på halv fire · 3:29 ett minutt på halv fire · 3:31 ett minutt
over halv fire · 3:38 åtte minutter over halv fire · 3:44 fjorten minutter over halv fire · 3:46 fjorten minutter på
fire · 3:53 sju minutter på fire · 3:59 ett minutt på fire · 12:29 ett minutt på halv ett · 12:44 fjorten minutter
over halv ett. The five-minute marks are unchanged: klokka tre, fem over tre, ti over tre, kvart over tre, ti på halv
fire, fem på halv fire, halv fire, fem over halv fire, ti over halv fire, kvart på fire, ti på fire, fem på fire,
halv tolv (11:30), halv ett (12:30).
Example explanation (3:16): "Den lange viseren er 14 minutter før halv. Vi sier fjorten minutter på halv fire."
3:44: "Den lange viseren er 14 minutter over halv. Vi sier fjorten minutter over halv fire."
Method: the progress response was stubbed to put the times on the tricky list, so each was asked tagged. Every
question was answered wrong and the result POST aborted, so nothing was written.

### For the stakeholder: Otto's Norwegian lines (native check welcome)
| When | English | Norsk |
|---|---|---|
| Right answer (one of) | Great job! · Well done! · You've got it! | Kjempebra! · Bra jobba! · Du klarte det! |
| Wrong answer (one of) | Almost! Let's look together. · Good try! Let's look at the hands. · Nearly there! Let's work it out together. | Nesten! Vi ser på det sammen. · Godt forsøk! La oss se på viserne. · Nesten der! Vi finner ut av det sammen. |
| Round with 8 or more right | What a round! I'm proud of you! | For en runde! Jeg er stolt av deg! |
| Round with fewer than 8 | Every round makes you better. Let's keep practising! | Hver runde gjør deg flinkere. La oss øve videre! |
| Round with 0 stars | Good practice! Try again? | Godt øvd! Vil du prøve igjen? |

### Upgrade path (v0.6.0 → v0.7.0)
I wrote a v2 row with exactly the `TellTimeData` shape v0.6.0 (`9c3141b`) stores into the local D1
(`schema_version 2`, XP 1234, level 5, 5 rounds, `lastNote "up"`, 3 tricky times: 3:16 `right 1` due round 6,
9:47 due 40, 11:30 due 30).
- `GET /api/apps` gave `version 3, xp 1234, level 5, played true`, and the home card showed "Level 5" and "1234 XP".
- `GET .../progress` kept all fields and the tricky list unchanged, and added `lastStars 0, lastBonus 0, bestStreak 0`.
- In the next round, 3:16 was asked with the tag (and only that one). After 10 of 10 right: +116 incl. +16, "Level 5, 1350 XP",
  the top line, "You learned 1 tricky time!".
- Stored after the round: `schema_version 3`, XP 1350, level 5, tricky `[9:47, 11:30]`, `lastStars 3`, `rounds 6`.

This was repeated 6 times (3 projects × retry), all the same. Rollback note: once a kid plays on v0.7.0, the row is v3. Treat
rollback below v0.7.0 like the v2 case in the runbook (roll forward).

## Exploratory testing
- Charters: the result screen across stay, oneMore, up, top, 0 stars and fast taps; Otto at 2 widths × 2 text sizes × 2 languages
  on 3 device projects; live-region behaviour (mutation batches, accessibility tree); reduced motion; nb wording at 28
  times; v2 → v3 upgrade; signed-out staging; headers.
- Observations:
  - **BUG-0017 (S4):** 320 px, 200% text: Otto's bubble in the game is only a few characters wide ("G / o / dt / fo / rs / øk / !").
    Readable at 375 px, and at 320 px with 100% text. Screenshot `qa-otto-wrong-nb-320-200-full.png`.
  - **BUG-0013 (S3, known):** nb 320 px 200% after a wrong answer, `scrollWidth` 347 vs 320, the same as on 30 Nov. Otto
    does not widen it (a right answer measures 320/320). en 320 px and nb 375 px are fine.
  - **ENH-0037 (idea, value 2):** 10 fast taps show "You got 10 of 10" with 0 stars and "+0 XP" and no reason. This works as
    designed, but a kid may find it confusing.
  - At 200% text the explanation is below the fold after a wrong answer (the clock fills the screen). **Got it**
    stays in view (sticky), so this is acceptable.
  - BUG-0014 has two causes now: the 30 s timeout during an 18 s `wrangler d1` seed (local), and `SQLITE_BUSY` → 500 on
    "create kid" while another worker seeds (main CI on `1e2a391`). The ENH-0012 and ENH-0027 describes are affected too.
    It is harness-only: production has no second process writing to D1. Noted on BUG-0014.

## Non-functional
| Check | Tool | Result |
|---|---|---|
| Accessibility | axe (`expectNoA11yViolations`) in the game after right and wrong answers at 375/320 px, 100/200%, en/nb; e2e a11y/layout/mascot specs; staging signed out | 0 serious/critical |
| Performance | bundle sizes | main JS 142.92 kB gzip (141.87 kB at v0.6.0), tell-time App chunk 5.36 kB gzip. Lighthouse not run (TASK-0027 tooling; host memory) |
| Security headers / HTTPS | `curl -sI --ssl-no-revoke` staging `/login`; smoke | CSP `default-src 'self'` (no inline), HSTS 1 year + subdomains, nosniff, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, Referrer-Policy `no-referrer`, Permissions-Policy, COOP; http → https 301 |
| Dependencies | `npm audit --audit-level=high` | 0 vulnerabilities |
| Console | `pageErrors` fixture | No page errors in any probe or spec |

## Findings filed
| ID | Type | Severity/Value | Title |
|---|---|---|---|
| BUG-0017 | bug | S4 | Tell the time: at 320 px with 200% text Otto's line breaks every few letters and is hard to read |
| ENH-0037 | enh | value 2 | Result screen tells me when answers were too fast to count, so 10 of 10 with 0 stars makes sense |
| (note) BUG-0014 | bug | S3 | Seen again; second cause (`SQLITE_BUSY` → 500 on create kid in CI); ENH-0012 and ENH-0027 describes affected |
| (note) BUG-0013 | bug | S3 | Re-measured with Otto: unchanged (347 px) |

## Risks / not tested
- Signed-in flows did not run on staging (no staging QA credentials, TASK-0028). They ran on a local `CI=1` build of the same app code.
- The host ran low on memory. The clean repeat of full run 5 was stopped by the host and not restarted. Unit tests come from CI on
  `1e2a391`, not a local run. Lighthouse was not run.
- No real phone, iOS/WebKit or real screen reader pass. "Announced once" comes from the DOM (one live region, one mutation
  batch, one occurrence in the accessibility tree).
- Rollback below v0.7.0 after kids play is one-way for tell-time progress (v3). Prefer rolling forward.
- Screenshots (QA scratch, not committed), in `<scratchpad>/qarg/shots/`: `qa-otto-{right,wrong}-{en,nb}-{320,375}-{100,200}[-full].png`,
  `qa-result-{en,nb}-{oneMore,stay,up,help,fast-taps}*.png`, `qa-nb-why-316.png`, `qa-nb-why-344.png`, `qa-upgrade-result-en.png`
  (not saved: my badge check failed first), `s2-otto-game-{right,wrong,result}-{en,nb}.png`.

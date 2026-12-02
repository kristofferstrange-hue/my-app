# Test report: adaptive levels, tricky times, levels 4–5 and the phone clock (v0.6.0 RC), sprint 02

| | |
|---|---|
| Date | 2026-11-30 |
| Tester | qa-engineer |
| Environment | staging https://skillquest-staging.eikeli.workers.dev (`/api/health` → `{"status":"ok","db":"ok","version":"051b4d4"}`) for signed-out checks; local `CI=1` build (`vite preview`, `E2E_PORT=4366`, own `CLOUDFLARE_DEV_REGISTRY_PATH`, fresh worktree with `node scripts/ensure-dev-vars.mjs`) for signed-in checks (TASK-0028) |
| Commit | `051b4d4` on main (release candidate for v0.6.0) |
| Items under test | ENH-0031, ENH-0032, BUG-0012; regression of ENH-0013, ENH-0022, ENH-0028, BUG-0006/0007/0009/0010, ENH-0026 |
| **Verdict** | **GO** for production v0.6.0. ENH-0031, ENH-0032 and BUG-0012 are `done`. There are no open S1/S2 bugs. Two new S3s (BUG-0013, BUG-0014) do not block the release. |

## Summary
Levels now move up after two good rounds (9+ of 10) and down after two hard rounds (5 or fewer), never below 1
and never above 5. XP is kept. Wrong times come back as tagged "tricky times" until they are learned. I checked
every rule over 28 API rounds and in the UI in en and nb at 375×667 and 320×568 with 200% text, and they
match the acceptance criteria. Old v1 progress (including `{}` and junk data) keeps its XP and level. Levels
4–5 and the phone clock fix pass. The regression pass over the rest of the sprint is green. One new S3
accessibility issue (BUG-0013): in Norwegian at 320 px with 200% text, the explanation after a wrong answer
scrolls the page sideways. It came with ENH-0013, not with this release's changes. One S3 test flake (BUG-0014)
affects the harness only.

## Automated results
| Suite | Command | Passed | Failed | Skipped | Duration |
|---|---|---|---|---|---|
| Unit, component, integration | `npm test` | 800/800 Vitest (54 files) | 0 | 0 | 3.1 min (with scripts) |
| Script tests | (part of `npm test`) | 40 | 0 | 0 | 66 s |
| Build | `npm run build` | OK (main JS 141.87 kB gzip, tell-time chunk 4.37 kB gzip) | | | |
| E2E full, local | `CI=1 E2E_PORT=4366 npx playwright test --project=desktop-chromium --project=mobile-chromium --project=tablet-chromium --output <own dir>` | 332 (+2 flaky) | 1 (BUG-0014, harness) | 19 | 17.0 min |
| E2E rerun, local, no retries | `... npx playwright test e2e/tell-time.spec.ts e2e/home-new.spec.ts` (3 projects, `--retries=0`) | 24 | 0 | 0 | 2.3 min |
| Smoke, staging | `BASE_URL=<staging> EXPECTED_VERSION=051b4d4 npx playwright test --project=smoke --grep @smoke` | 11 | 0 | 0 | 51 s |
| E2E signed out, staging | `BASE_URL=<staging> npx playwright test layout a11y i18n routing mascot tell-time session-ended` (desktop + mobile) | 42 | 0 | 34 (sign-in / local-only) | 46 s |
| QA probes: adaptive rules, migration, UI (temporary spec, not committed) | local `CI=1`, desktop project with per-test viewports | 13 | 1 (→ BUG-0013) | 0 | 2.7 min |
| QA probe: overflow after a wrong answer, en/nb × levels 1/3/4/5 × 320/375 | same | 15 | 1 (wrangler clean-up error in my probe; the measurement passed) | 0 | 2.4 min |
| QA probe: the same overflow check on the previous main `6d4d899` | same, `E2E_PORT=4367` | 2 (both measured 347 px, so the same bug) | 0 | 0 | 47 s |

**About the full-run failure (BUG-0014):** `tell-time.spec.ts:343` (level 5 wordings) failed all three tries on
desktop-chromium. `:343` and `:426` (level 4→5) were flaky on tablet-chromium. The trace shows the
`wrangler d1 execute --local` seed took about 27 s, so the default 30 s test timeout ran out. The retries then
overlapped `setup.spec.ts` "with zero admins", and the 40 s admin wait does not fit in 30 s. Run on their
own, all 24 tests in these specs pass with no retries. This is a harness problem, not a product problem.

## Acceptance verification
| Item | Criterion | Result | Evidence / note |
|---|---|---|---|
| ENH-0031 | Reach level 4 and 5 (judged against the ENH-0032 rule) | PASS | API probe: 9,9 moves up at every step 1→5. e2e "level 4 to 5": "Nytt nivå! Du er nå på nivå 5." and the card "Nivå 5". Probe: card "Level 5" |
| ENH-0031 | Level 5 is the top | PASS | 10, 10, 10 at level 5 → `top` ("Great round! You are on the top level."), stays 5, no error |
| ENH-0031 | Level 4 = every 5 minutes, no repeats, ≥5 new marks | PASS | e2e (all 5-minute times, no 7/8/9-minute options); probes asked e.g. 1:25, 2:35, 10:10, 4:05, all distinct; ≥5 fresh in `questions.test.ts` |
| ENH-0031 | Level 5 = any minute, ≥5 off the 5-minute marks | PASS | Probes asked 7:46, 9:29, 3:19, 5:34, 9:06; unit tests for the rule |
| ENH-0031 | Plausible wrong options incl. level-5 mistakes | PASS | `questions.test.ts` "level-5 mistakes" (3:17 → 3:15/3:20/3:16/3:18 over 50 seeds). In the UI, 4 distinct options on every question |
| ENH-0031 | Clock 3:16 = 98°, 60 ticks | PASS | `explain.property.test.ts` |
| ENH-0031 | Wording, 720 × 2 | PASS | `wording.test.ts`, `explain.property.test.ts` |
| ENH-0031 | Phone 375 px, longest wordings | PASS | e2e "level 5 wordings on a 375 px phone": text inside the buttons, ≥ 44 px, no sideways scroll |
| ENH-0031 | Server: recount, any minute, max 5 | PASS | `server.test.ts`. The probe's claimed `score: 10` was ignored |
| ENH-0031 | Docs | PASS | User guide (en, with an nb table) lists all 5 levels; CHANGELOG [Unreleased] |
| ENH-0032 | Level up needs two good rounds; 8 resets | PASS | Probe: 9 → `oneMore` (en "Great round! One more like that and you reach level 3."), 9,8,9 → no up, 9,9 → up |
| ENH-0032 | Top level | PASS | as ENH-0031 |
| ENH-0032 | Drop back kindly, XP kept, 6–8 resets | PASS | UI en/nb at 375/320 px with 200% text: level 3 → 2 with "Let's practise half hours a bit more. You're on level 2 now, and you keep all your XP." / "La oss øve litt mer på halvtimer. Du er på nivå 2 nå, og du beholder alle poengene dine.", XP 700 → 730. Probe: 5,7,5 → no drop; 5,4 at level 5 → 4 |
| ENH-0032 | Never below 1 | PASS | Probe: 0,5 and 3,2 at level 1 → `floor`. UI: "Good practice! Let's keep going." / "Godt øvd! Nå fortsetter vi.", stays level 1 |
| ENH-0032 | Tricky times stored by the server only | PASS | 3:30 wrong → `tricky [{h:3,m:30,need:2,right:0,due:2}]`. A client-sent `tricky` was stripped |
| ENH-0032 | Re-asked until learned; gap; reset on wrong | PASS | Right in round 2 → due round 4; wrong in round 4 → `right: 0`; right in rounds 5 and 7 → removed, `lastLearned 1`; UI "You learned 1 tricky time!" / "Du lærte 1 vrient klokkeslett!" |
| ENH-0032 | At most 3 per round, the oldest, no repeats | PASS | UI with 4 due + 1 not due + 1 off-level: exactly 3:30, 6:45 and 9:00 tagged (12:15, the newest due, waited); 10 distinct times (4 runs) |
| ENH-0032 | Level fit | PASS | 3:20 never asked at level 3 and kept on the list. After the level-up it came back tagged at level 4 (4 runs) |
| ENH-0032 | Too fast does not count | PASS | 10 right in < 300 ms counted as a hard round (two of them dropped 2 → 1). A right tricky answer in 100 ms → `right: 0` |
| ENH-0032 | Rushed mistakes need 3 | PASS | 4:15 wrong in 1.5 s → `need: 3`, learned after 3 rounds right |
| ENH-0032 | Take your time nudge | PASS | 2nd wrong answer in 500 ms: nudge in the `role=status` region; Got it focused and in view; clock ≥ 50% in view at 320×568 and 375×667 with 200% text (en/nb) |
| ENH-0032 | Try-again tag (text, not colour only) | PASS | "Let's try this one again" / "Den prøver vi igjen" with an icon, in view |
| ENH-0032 | Result screen "Let's practise these again" | PASS | 2 wrong → 2 items "words (h:mm)" in en and nb, e.g. "twenty-five past one (1:25)"; the block is hidden with 0 wrong |
| ENH-0032 | Stored progress keeps working (v1) | PASS | v1 rows seeded locally: level 3 / 1234 XP, level 2 / `{}`, level 1 / junk (`rounds:"x"`, `goodRounds:7`). `/api/apps` and `/progress` kept XP and level, counters 0, no tricky times, card "Nivå N", no page errors. The next round stored `schema_version 2`, with XP +70 and the same level |
| ENH-0032 | List stays small | PASS | 30 wrong times → 20 stored, keys `due,h,m,need,right` only (1194 bytes) |
| ENH-0032 | Docs | PASS | User guide (levels, tricky times, XP kept, nb table), CHANGELOG, `docs/architecture.md` v2 shape |
| BUG-0012 | Clock and explanation together on small phones | PASS | e2e at 375×667 and 320×568 (3 projects, no retries); probes at 200% text |
| Regression | Otto, the explanation, layout, session end, "New!" | PASS | `mascot`, `layout`, `session-ended`, `home-new`, `tell-time`, `a11y`, `i18n` all green in the full run (local) and signed out on staging |

## Exploratory testing
- Charters covered: the level going up and down over 28 rounds (floor at 1, top at 5, counter resets, fast
  taps); the tricky-times life cycle (gap, reset, rushed, cap, level fit, oldest first); result-screen lines in
  en and nb (up, oneMore, top, stay, down, floor, learned, practise list); 375×667 and 320×568 at 200% text,
  across levels 1/3/4/5 in en and nb; v1 / `{}` / junk progress migration; a client sending its own list and
  score; staging headers and Lighthouse.
- Observations:
  - **BUG-0013 (S3):** nb, 320 px, 200% text: after any wrong answer, the two hand lines of "Slik leser du
    klokka" end at x = 347 (`scrollWidth` 347 > 320), so the page scrolls sideways. en at 320 px and nb at
    375 px are fine. The same happens on `6d4d899`, so it came with ENH-0013, not with this release's
    changes. Screenshot: `qa-overflow-nb-L3-320-wrong2.png`.
  - Fast taps (< 300 ms) still earn 10 XP each, while counting as wrong for levels. This is by design until
    ENH-0012.
  - The server trusts the client for *which* times were asked: 10 posted right answers for any times count as
    a good round. This is known and accepted in the design (worst case is a missed re-ask). ENH-0024 (result
    rate limit) is related.
  - Words break mid-word at 320 px with 200% text ("h/al/v"). This was accepted at the BUG-0007 review.
  - Production readiness: after v0.6.0 stores v2 data, a rollback to v0.5.0 breaks `GET /api/apps` (the whole
    home game list), not only the game. I added a note on TASK-0043 and recommend its runbook line before or
    with v0.6.0.

## Non-functional
| Check | Tool | Result |
|---|---|---|
| Accessibility | axe (`expectNoA11yViolations`) on the result screen at 320/375 px with 200% text, en/nb; existing a11y, layout and mascot specs; Lighthouse on staging `/login` | 0 serious/critical; Lighthouse accessibility 100 (mobile and desktop) |
| Performance | Lighthouse 12 on staging `/login` | Not measured: `NO_NAVSTART` with Playwright Chromium and Edge (tooling, TASK-0027). Bundle: main 141.87 kB gzip (140.02 kB at `639f491`), tell-time chunk 4.37 kB gzip |
| Security headers / HTTPS | `curl -sI --ssl-no-revoke` on `/`, `/login`, `/api/health`; smoke | CSP `default-src 'self'` (no inline), HSTS 1 year + subdomains, nosniff, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, Referrer-Policy `no-referrer`, Permissions-Policy, COOP; http → https 301 |
| Console / broken links | Lighthouse, `pageErrors` fixture | Only the expected signed-out 401 on `/api/me`. `/robots.txt` returns the SPA HTML (noted on BUG-0003) |
| Privacy | stored tell-time data | Only times, counts, round numbers and the last round's summary |

## Findings filed
| ID | Type | Severity/Value | Title |
|---|---|---|---|
| BUG-0013 | bug | S3 | Tell the time (nb): after a wrong answer at 320 px with 200% text the explanation's hand lines stick out and the page scrolls sideways |
| BUG-0014 | bug | S3 | e2e: tell-time tests that seed a kid in the local D1 time out in a full local run (30 s test timeout) |
| (note) TASK-0043 | task | — | Rollback below v2 also breaks the home game list; do the runbook line with v0.6.0 |
| (note) BUG-0003 | bug | S4 | `/robots.txt` returns HTML too |

## Risks / not tested
- Signed-in flows were not run on staging (no staging QA credentials, TASK-0028). They ran on a local
  `CI=1` build of the same commit.
- No real phone, WebKit/iOS or screen reader pass; Chromium device emulation and the accessibility tree only.
- Lighthouse performance not measured (tooling failure).
- Rollback after v0.6.0 is one-way for tell-time progress (TASK-0043): prefer rolling forward.
- Screenshots (QA scratch, not committed): `qa-adaptive-result-{up,down,practise}-{en,nb}-{320,375}-200.png`,
  `qa-adaptive-result-floor-*.png`, `qa-adaptive-nudge-*.png`, `qa-overflow-nb-L*-320-wrong*.png`.

## Addendum 2026-12-02: release candidate is now `9c3141b`
- **BUG-0015 (S2): PASS → done.** Main CI 46678075152 on `9c3141b` success, both jobs, including the
  "Dependency audit" step; E2E 335 passed, 19 skipped. Deploy staging 46678075775 on `9c3141b` success.
  `git show 9c3141b -- package-lock.json` is only `cross-spawn` 7.0.6 → 7.1.2 (dev; version, resolved, integrity).
- **Changes since `051b4d4`** (`git diff --stat 051b4d4 9c3141b`): `docs/runbook.md`, `package-lock.json`, `team/` files only. No app code.
- **Staging smoke:** `/api/health` → `{"status":"ok","db":"ok","version":"9c3141b"}`;
  `BASE_URL=https://skillquest-staging.eikeli.workers.dev EXPECTED_VERSION=9c3141b npx playwright test --project=smoke --grep @smoke`
  → 11 passed, 0 failed (9.9 s). Security headers (CSP, HSTS, nosniff, `X-Frame-Options: DENY`) unchanged.
- **TASK-0043: PASS → done.** The runbook "Roll back" section matches the code (rollback below v0.6.0 gives a 500 in Tell the time
  and on `GET /api/apps`, no data lost; roll forward, hide via `PREVIEW_ONLY_APP_IDS`, or roll back only to >= v0.6.0). The anchors resolve.
- **Open S1/S2:** 0 (`backlog.py list --status open`).
- **Verdict: GO for v0.6.0 at `9c3141b`** (policy B is met). The risks above still apply.

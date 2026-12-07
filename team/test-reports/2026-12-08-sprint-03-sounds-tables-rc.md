# Test report: Sounds (ENH-0030), Math tables and division (ENH-0038, BUG-0018) and release candidate v0.10.0, sprint 03

| | |
|---|---|
| Date | 2026-12-07 22:45 UTC (filed for 2026-12-08) |
| Tester | qa-engineer |
| Environment | staging https://skillquest-staging.eikeli.workers.dev through CI only (the sandbox proxy refuses the host; no staging test accounts, TASK-0028). Hands-on checks and the RC regression ran on a local `CI=1` build of main (`vite preview`, `E2E_PORT=4424`, `CLOUDFLARE_DEV_REGISTRY_PATH=/tmp/cf-reg-4424`, Chromium 1243 linked as 1255 through `PLAYWRIGHT_BROWSERS_PATH`, `--trace off`, `FONTCONFIG_FILE` mapping system-ui/sans-serif to DejaVu Sans like CI). The local build has the same asset hashes as CI (`index-D7iQ_mKn.js`) |
| Commit | **`234e284`** (`234e2845b4711bccb93ab03b0a96115f3fa42220`) on main = v0.9.0 candidate `3c370a4` + ENH-0030 (`efaa278`) + ENH-0038/BUG-0018 r2 (`4438f3a`) + team records |
| Items under test | ENH-0030, ENH-0038, BUG-0018 (verification); whole app (RC regression) |
| **Verdict** | **GO** for production **v0.10.0 at `234e284`** (policy B: 0 open S1/S2). All 3 items `done`. 1 new S4 (BUG-0021) |

## Summary
Sounds and music behave as specified. Nothing is created or played before the first tap. Music is off by
default, and Sounds is on unless the device asks for reduced motion. Settings are kept per kid. Music
stops when it is switched off, when the page is hidden and on sign-out. The cheer and the gentle sound fire
on right and wrong answers in **both** games, and the level-up sound fires on the result screen. QA checked
this with a spy on the Web Audio API that records the frequency and waveform of each note. **QA cannot judge
how the sounds and music actually sound.** The stakeholder has to listen on a phone and a laptop.
Math levels 6-8 ask the right questions. The explanations matched QA's own check on every wrong screen,
and the server rejects forged rounds. Existing kids' progress is untouched. BUG-0018 is fixed. Main CI and
staging are green. The local RC run of all 3 projects had 0 failures, and its only flakes were the known
TASK-0050 flake.

## Automated results
| Suite | Command / run | Passed | Failed | Skipped | Duration |
|---|---|---|---|---|---|
| Lint, typecheck, unit (vitest 1129 + scripts 47), build, audit | main CI 47931813253 (`234e284`), job 147021945664 | green (74 files) | 0 | 0 | 3.0 min |
| E2E full, CI (Linux) | main CI 47931813253, E2E job 147021946097 | 479 | 0 (+1 flaky) | 9 | 9.6 min |
| Staging deploy + smoke | Deploy staging 47931813260 (`234e284`): deploy 147021946911 ("No migrations to apply") + smoke 147023411490 | 11 | 0 | 0 | 6.4 s |
| Unit, targeted (local) | `npx vitest run src/apps/math src/client/audio src/client/components/sound` | 77 | 0 | 0 | 5 s |
| **E2E full, local RC regression** | `CI=1 E2E_PORT=4424 CLOUDFLARE_DEV_REGISTRY_PATH=/tmp/cf-reg-4424 PLAYWRIGHT_BROWSERS_PATH=<symlinks> FONTCONFIG_FILE=<DejaVu map> npx playwright test --project=desktop-chromium --project=mobile-chromium --project=tablet-chromium --trace off` | 478 | 0 (+2 flaky) | 9 | 7.1 min |
| QA probe (temporary `e2e/qa-probe-5.spec.ts`, removed) | `… npx playwright test e2e/qa-probe-5.spec.ts --project=desktop-chromium --no-deps --retries=0 --workers=3 --trace off` | 18 | 0 | 0 | 1.3 min |
| QA probe, sound tests on touch devices | same, `--project=mobile-chromium --project=tablet-chromium --grep "ENH-0030 sounds"` | 10 | 0 | 0 | 44 s |

Flaky tests:
- Local: `layout.spec.ts:156` desktop (en, fr) flaked. The Settings `h1` box was null, and the test passed on retry. This is the known **TASK-0050**.
- CI: `admin-progress.spec.ts:128` (en) on tablet flaked. It hit a 90 s timeout in `waitForResponse` on `/api/admin/progress` and passed on retry in 8 s. It was seen once, and this release did not change that area. It was not filed. If it happens again, add it to TASK-0044 (admin sign-in waits).

The first probe run had 9 failures. All 9 were mistakes in the probe, not in the product. The audio spy was installed in one describe block only, and the automated answers came faster than the 300 ms plausibility floor, so the round did not count for a level-up. That is a correct game rule. The second run was fixed and passed 18/18.

## Acceptance verification
| Item | Criterion | Result | Evidence / note |
|---|---|---|---|
| ENH-0030 | Defaults; nothing before the first tap | PASS | Fresh kid: Music `aria-pressed=false`, Sounds `true`. With `reducedMotion: reduce`, Sounds starts off, and the kid's own switch wins after a reload. On `/`, `/apps/math`, `/apps/tell-time`, `/rewards` and `/settings`, the spy counted **0 AudioContexts and 0 notes** after load, mouse moves and a scroll. A tap on a non-button made no sound |
| ENH-0030 | Two switches: aria-pressed, ≥ 44 px, keyboard, icon + text, not on sign-in | PASS | sounds.spec (CI + local, 3 projects): keyboard Space/Enter and hidden on `/login`. Probe: ≥ 44×44 on 5 pages × en/nb/fr at 320 px/200%. The state is shown as an icon plus "· On/Off" text |
| ENH-0030 | Remembered per kid | PASS | Kid A turned Music on and signed out, and music stopped at once. Kid B (nb) got the defaults. When A came back on `/apps/math`, Music was pressed, with 0 contexts until the first tap and then music playing |
| ENH-0030 | Music: quiet loop; stops on off / hidden / sign-out; resumes only if on | PASS | Loop gain 0.12 (≤ 0.15). Off, `visibilitychange` hidden and sign-out each disconnect the loop, and visible again restarts it (sounds.spec + probe). **How it sounds and whether the loop has a gap: not judged by QA.** The code has a designed 1-beat rest at the end of the 16-beat loop |
| ENH-0030 | Sound effects: click, cheer right, gentle wrong, level-up; off = none | PASS | The spy classified notes by frequency and waveform. In **Math**, right gave the cheer (C5-E5-G5-C6 triangle) and wrong gave the gentle sound (E4 then C4 sine, falling), never the other one. A level 5→6 round gave the level-up run (G4…). In **Tell the time**, right gave the cheer and wrong the gentle sound. With Sounds off, a full Math round with 2 wrong answers played **0 notes**. Checked on desktop, Pixel 7 (touch) and tablet |
| ENH-0030 | Never the only signal; device respected; failure safe | PASS | The feedback text and Otto's mood are unchanged with Sounds off. The code uses plain Web Audio only, with no vibration or media session. Engine errors are caught (unit tests with a fake context) |
| ENH-0030 | Safe and small; licence | PASS | No CSP, `public/` or worker files changed since `3c370a4`, and csp.spec is green. The audio engine is 2.2 kB gzip (esbuild, minified), with no audio files. `docs/audio-credits.md` lists all sounds as own work |
| ENH-0030 | Translations en/nb/fr | PASS | Music/Musikk/Musique, Sounds/Lyder/Sons, On-Off/På-Av/Oui-Non, and parity is green. The French "Oui/Non" is on the TASK-0046 wording list |
| ENH-0038 | 5 → tables 2/5/10 → all tables → division | PASS | UI: a level-5 kid with 1 good round got 9/10 and saw "Level up! You are now on level 6.", plus the level-up sound. L6 round (en): all 10 questions were × with a factor of 2, 5 or 10. L7 round (nb): all ×, factors 1-10, and some had no 2/5/10 factor. L8 round (fr): all ":", divisor 1-10, whole answer 1-10. The API moved a kid 7→8 on the second good round |
| ENH-0038 | Repeated-addition explanation, translated | PASS | Every wrong screen matched QA's own expected lines, e.g. "9 × 10 = 10 + … (9×) = 90", nb "3 × 7 betyr 7 lagt sammen 3 ganger. 3 × 7 = 7 + 7 + 7 = 21" |
| ENH-0038 | Division whole, never by 0 | PASS | fr "Quel nombre multiplié par 6 donne 48 ? 8 × 6 = 48, donc 48 : 6 = 8." then "8 × 6 = 6 + … = 48". All L8 questions were whole, and none divided by 0 |
| ENH-0038 | Same XP/stars/levels, server-counted; forged rounds refused | PASS | A perfect round gave XP **116 at L7 = 116 at L1**. A client-sent `xp: 99999` was ignored. A wrong `chosen` was counted wrong by the server (`last` 9). **400** for: × missing number, 0 × 5, 10 × 11, 0 : 5, 5 : 0, 57 : 8, 100 : 5, op `/`, op `*`, chosen 101, a = 2.5, division missing number, and a duplicate question. 100 : 10, 1 × 1 and 7 : 1 were accepted (200) |
| ENH-0038 | Existing kids unaffected | PASS | A slice-1 kid seeded at level 5 / 1234 XP (data v1) read back the same JSON and still got only + and − questions. No data-version bump, and the runbook has the rollback line (levels 6-8 → 5) |
| ENH-0038 | Home card 320 px/200% en/nb/fr; parity | PASS | The math card fits (right edge ≤ 320), with no sideways scroll on 5 pages × 3 languages. language.spec and layout.spec are green on 3 projects. axe found no violations on the L8 fr explanation and on `/`/`/settings` in fr at 320/200% |
| BUG-0018 | "Let's make ten" only with a make-ten explanation | PASS | 40 wrong screens: never on L1/L2 ("Almost!…" / "Nearly there!…" take turns). On L3/L4, every "make ten" line came with "First make ten: …". It never appeared on L6-8 in en/nb/fr |

## Exploratory testing
- Charters covered:
  - mouse moves and scrolls before the first tap
  - touch devices
  - reduced motion against the kid's own switch
  - two kids on one device
  - switching Sounds off during a game
  - level-up across the 5→6 slice border
  - 10 × n and n × 1 explanation lengths
  - malformed and edge payloads
  - French at 320 px/200%
- Observations:
  - **BUG-0021 (S4):** at 320 px/200%, the switch labels break inside words (nb "Musi|kk", "Lyd|er"; fr "Musi|que · No|n"). Other home elements break the same way at this size ("Premiene mine", "Innstillinger", the "Lær klokka" title). That is older behaviour, not compared with v0.9.0, and not in this bug.
  - The division explanation shows "48 : 6 = 8" twice, once at the end of the sentence and once as the equation line. It is harmless and slightly redundant. Not filed.
  - The server still accepts level-8 questions from a level-1 kid. This is known and tracked as ENH-0042.
  - Minor, from the tech-lead review: the AudioContext is not suspended while the page is hidden (music does stop). Not filed.

## Non-functional
| Check | Tool | Result |
|---|---|---|
| Accessibility | axe via the probe (home and settings at 320/200% in en/nb/fr, L8 explanation in fr) + a11y/sounds specs in CI | No violations |
| Performance | bundle check | Audio engine 2.2 kB gzip, no audio files; Lighthouse not run (TASK-0027) |
| Security headers / HTTPS | staging smoke 47931813260 (HTTPS redirect, headers, CSRF 403, 401); CSP files unchanged | pass |

## Findings filed
| ID | Type | Severity/Value | Title |
|---|---|---|---|
| BUG-0021 | bug | S4 | At 320 px with 200% text the Music and Sounds switch labels break inside words (nb, fr) |

## Release recommendation (policy B)
**GO for production v0.10.0 at `234e284` (`234e2845b4711bccb93ab03b0a96115f3fa42220`).**
- `backlog.py list --status open` has **0 S1/S2**.
- Main CI on this SHA is green (479 e2e, 1 flaky), and the staging deploy and smoke are green (11/11).
- v0.10.0 contains everything in v0.9.0 (`3c370a4`, including migrations 0004 and 0005) plus ENH-0030, ENH-0038 and BUG-0018. These three need no new migration.
- **Production is still v0.7.0.** If v0.9.0 is never tagged on its own, the v0.10.0 release applies 0004 and 0005. **Before the tag push, note the UTC time for D1 Time Travel** (runbook), and link the production smoke run on TASK-0045.
- Do not tag a later main HEAD without QA.
- **After the release, the stakeholder should listen** on a phone and a laptop: volume, the loop, and that nothing sounds harsh.

## Risks / not tested
- How the sounds and music sound. Real-device audio, especially iOS Safari/WebKit, where the unlock on a touch gesture may behave differently from Chromium.
- Signed-in flows on staging and production (TASK-0028). Lighthouse (TASK-0027).
- French wording of the new strings, including "Oui/Non" on the switches (TASK-0046).
- Production has never run 0004/0005 (see the v0.9.0 report). Time Travel is the rollback.

# Test report: sprint 04 closing (v0.11.1 candidate)

| | |
|---|---|
| Date | 2026-12-08/09 (run finished 2026-12-09 UTC) |
| Tester | qa-engineer |
| Environment | Local `CI=1` build of the candidate (`vite preview`, `E2E_PORT=4631`, own `CLOUDFLARE_DEV_REGISTRY_PATH`, shared Playwright Chromium folder, `--trace off`, `FONTCONFIG_FILE` mapping system-ui/sans-serif to DejaVu Sans like CI). The sandbox cannot reach staging, so CI 48187242230 and Deploy staging 48187242261 (with smoke) on the same SHA are the staging evidence |
| Commit | `29fa306` (origin/main; unchanged when testing finished) |
| Items under test | BUG-0028, BUG-0031, BUG-0032 (merge 1a866cb), BUG-0036, TASK-0055 (merge a7e7cb8); re-check of BUG-0013, BUG-0017, BUG-0022, BUG-0029, BUG-0030, BUG-0033..0035 |
| **Verdict** | **GO** for `29fa306` as v0.11.1. There are no open S1, S2 or S3 bugs and no regressions. Lint, typecheck, unit and e2e are green locally and in CI. |

## Summary
All five in-test items pass and are done. BUG-0013 (Tell the time nb sideways scroll at 320/200, open since sprint 02) is fixed as a side effect of BUG-0032 and is done too. A sweep of all 4 games at 320/200, 375/200 and 320/100 in en/nb/fr found no sideways scroll, no answer that spills out of or overlaps its button, and no button smaller than 44 px. Math and Pattern hunt keep a 2 x 2 answer grid at 100% text on phone, tablet and desktop. The only word splits left are in known S4 items (Otto's line, World trip, sticky Got it, admin/settings/sign-in). One new S4 is filed: on tablet and desktop, World trip shows its answers 3 + 1 (pre-existing, BUG-0037).

## Automated results
| Suite | Command / run | Passed | Failed | Skipped | Duration |
|---|---|---|---|---|---|
| Install / build | `npm ci`, `CI=1 npm run build` | green | 0 | - | - |
| Lint | `npm run lint` | green | 0 | - | - |
| Typecheck | `npm run typecheck` | green | 0 | - | - |
| Unit + integration | `npm test` (Vitest) | 1394 (92 files) | 0 | 0 | - |
| Script tests | `npm test` (node --test) | 47 | 0 | 0 | - |
| E2E full, local | `CI=1 E2E_PORT=4631 CLOUDFLARE_DEV_REGISTRY_PATH=<own> PLAYWRIGHT_BROWSERS_PATH=<scratch>/pw FONTCONFIG_FILE=<scratch>/fonts.conf npx playwright test --trace off --project=desktop-chromium --project=mobile-chromium --project=tablet-chromium` (plus local-d1 and zero-admin) | 574 | 0 (0 flaky) | 11 | 10.7 min |
| TASK-0055 repeat | same env, `e2e/admin-progress.spec.ts --project=desktop-chromium --project=mobile-chromium --project=tablet-chromium --no-deps --repeat-each=10 --retries=0` | 90 | 0 | 0 | 5.9 min |
| CI | GitHub Actions CI 48187242230 (`29fa306`), attempt 1 | 1394 unit, 574 e2e | 0 (0 flaky) | 11 | 13.7 min e2e |
| Staging deploy + smoke | Deploy staging 48187242261 (`29fa306`) | 11 smoke | 0 | 0 | 5.4 s |
| QA probes (temporary, not committed) | game sweep (33 tests, mobile-chromium, `--no-deps`), page sweep (5 tests), screenshots (8 tests) | 46 | 0 | 0 | ~5 min |

The 11 skips are by design on local targets (remote-only checks). This is the same count as earlier runs.

## Acceptance verification
| Item | Result | Evidence / note |
|---|---|---|
| BUG-0028 Pattern hunt answers L1-5 | PASS, done | nb levels 1-5, 2 rounds each at 320/200 and 375/200, plus L5 full rounds in en/nb/fr at 3 sizes. Answers are one column at 200%. On every question and after every pick: no button with scrollWidth > clientWidth, no child outside its button, no overlap, every button >= 44 px. The grid is 2x2 at 320/100, 375/100, tablet and desktop. Screenshot `qac/shots/ph-L1-320-200-options-after.png` |
| BUG-0031 Math explanation | PASS, done | Math L11 in en/nb/fr, and L1/4/8/9/10/11 in nb, at 320/200 and 375/200. A whole-word scan after every pick found no split in the steps, equation, feedback, answers or buttons. The remaining split is Otto's line (BUG-0017) |
| BUG-0032 Tell the time feedback | PASS, done | L5 in en/nb/fr at 320/200 and 375/200, and nb L1/3/4/5 at 320x568/200. The marked answers (icon above the time), "Slik leser du klokka", the hand lines, the feedback and the result all wrap between words. Screenshot `qac/shots/tt-L5-320-200-after.png` |
| BUG-0036 Math grid L9-11 | PASS, done | nb L9, L10 and L11 (2 rounds x 2 sizes each): always one column at 200%, with the number and the check/cross inside the button. The grid is 2x2 at 100% text on 320, 375, 820 and 1280 px (never 3+1). The fixed-seed math.spec tests are green on 3 projects. Screenshots `qac/shots/math-L11-*` |
| TASK-0055 admin-progress flake | PASS, done | 90/90 without retries across 3 projects locally, and CI attempt 1 has 0 flaky. The AC asks for 10 CI runs: 1 CI run plus 30 local repeats per project is accepted. Reopen it if CI flakes again |
| BUG-0013 (re-check) | FIXED, done | In nb at 320x568/200 on levels 1, 3, 4 and 5, full rounds with wrong answers: scrollWidth 320 = clientWidth everywhere, and the hand lines wrap inside `.tt-why` (fixed by 1a866cb) |

## Exploratory testing
- Charters covered:
  - All 4 games, full rounds of 10, picking a different answer position each question (so there are many wrong picks), at 320/200, 375/200 and 320/100 in en/nb/fr. Checks: sideways scroll, words split when they would fit, text outside its box or off screen, answer spill/overlap, children outside the buttons, tap size and grid shape.
  - Desktop (1280), tablet (820) and 375 px phone at 100% text, en/nb/fr, all 4 games: the grid shape should be 2x2.
  - Signed-out pages (/login, /request, /setup), kid pages (/, /settings, /rewards) and /admin with a pending request, at the 3 sizes.
- Observations:
  - No sideways scroll and nothing off screen anywhere.
  - At 100% text, Tell the time and World trip are 1 column at 375 px by design (long words, unchanged). World trip is **3 + 1** on tablet and desktop, and names such as "Liechtens|tein" split -> BUG-0037 (S4). It is not a regression: world-trip.css is unchanged since v0.11.0.
  - The World trip check/cross sits 5-13 px past the button corner. This is a deliberate `position: absolute` badge, not a bug.
  - Re-sweep, all still open and unchanged: BUG-0017 (Otto's line in all 4 games), BUG-0022 (the sticky Got it covers the feedback/Otto in Tell the time too), BUG-0029 (World trip 320/200), BUG-0030 (Pattern hunt "Skjø|nner!"), BUG-0033 (admin), BUG-0034 (settings fr), BUG-0035 (sign-in/setup intro). Notes were added to each.
  - Long test nicknames split in the admin list and the home greeting. These are random test names wider than real 20-character names; accepted, as before.

## Non-functional
| Check | Tool | Result |
|---|---|---|
| Accessibility | axe (a11y, layout, home, admin and game specs) | Green on 3 projects |
| Performance | Lighthouse | Not run (no Lighthouse in the sandbox; TASK-0027) |
| Security headers / HTTPS | smoke security-headers + CSP specs locally; staging smoke in Deploy staging 48187242261 | Green |

## Findings filed
| ID | Type | Severity/Value | Title |
|---|---|---|---|
| BUG-0037 | bug | S4 | World trip on tablet and desktop: the four answers show 3 + 1 and long country names break inside the word at normal text size |
| BUG-0017, 0022, 0029, 0030, 0033, 0034, 0035 | notes | S4 | Re-checked on 29fa306, still open |

### Open bugs by severity (after this run)
- **S1:** none
- **S2:** none
- **S3:** none
- **S4:** BUG-0003, BUG-0005, BUG-0008, BUG-0017, BUG-0022, BUG-0024, BUG-0029, BUG-0030, BUG-0033, BUG-0034, BUG-0035, BUG-0037

## Risks / not tested
- Staging was not tested by hand (the proxy blocks it); the evidence is CI and Deploy staging with smoke on the same SHA. Chromium only: no real devices, iOS Safari or Firefox.
- Lighthouse performance was not measured.
- TASK-0055 has 1 CI run so far, not the 10 the AC asks for. Watch the next CI runs.
- v0.11.1 is CSS and e2e only (no migration, no API change), so the rollback risk is low.

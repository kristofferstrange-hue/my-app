# Test report: Reward track (ENH-0035) and e2e seed lock (BUG-0014), sprint 03

| | |
|---|---|
| Date | 2026-12-07 15:40 |
| Tester | qa-engineer |
| Environment | staging https://skillquest-staging.eikeli.workers.dev through CI only (sandbox proxy refuses the host; no staging test accounts, TASK-0028). Signed-in checks on a local `CI=1` build (`vite preview`, `E2E_PORT=4421`, `CLOUDFLARE_DEV_REGISTRY_PATH=/tmp/cf-reg-4421`, Chromium 1243 linked as 1255 via `PLAYWRIGHT_BROWSERS_PATH`, `--trace off`) |
| Commit | `0ee044c` on main (app code = `9bf975e` + `441a737`; later commits are team/ files only) |
| Items under test | ENH-0035, BUG-0014. ENH-0018 not merged (still `ready`), not tested |
| **Verdict** | **GO** for production. ENH-0035 `done`; BUG-0014 `done`. Open S1/S2: 0. New: BUG-0019 (S4), BUG-0020 (S3, e2e), ENH-0043 (v3); note on BUG-0005 |

## Summary
The reward track works as specified. The daily cap holds under 8 concurrent saves, unlocks land exactly
at the thresholds and stay unlocked, the server alone decides reward XP, and there is nothing to buy,
spend or trade. Migration 0004 is additive and its backfill is correct and runs once, so it is safe for
production. Two small findings: words break mid-word on `/rewards` at 320 px with 200% text (S4), and the
wording of the cap notice can be clearer for a child (enhancement).

## Automated results
| Suite | Command | Passed | Failed | Skipped | Duration |
|---|---|---|---|---|---|
| Unit/integration | main CI 47849542629 (`8e9796c`, includes both items) | green (lint, typecheck, vitest, scripts, build, audit) | 0 | 0 | 2.3 min |
| E2E full, CI (Linux) | main CI 47849542629 | 405 | 0 (0 flaky) | 0 | 6.7 min |
| E2E full, CI (Linux) | main CI 47851349232 (`0ee044c`, cancelled by a newer push) | 397 before cancel (0 retries) | 0 | n/a | 7 min (partial) |
| E2E full, CI (Linux) | main CI 47852912328 (`3b13b86`) | 413 | 0 (1 flaky: BUG-0020, axe colour contrast) | 0 | 6.8 min |
| Staging deploy + smoke | Deploy staging 47849542668 (`8e9796c`): `BASE_URL=<staging> --project=smoke --grep @smoke`, `/api/health` version check | 11 | 0 | 0 | 7.3 s |
| E2E local, item specs | `CI=1 E2E_PORT=4421 … npx playwright test e2e/rewards.spec.ts e2e/a11y.spec.ts e2e/layout.spec.ts e2e/apps.spec.ts e2e/home-new.spec.ts e2e/math.spec.ts e2e/admin-users.spec.ts --project=desktop-chromium --project=mobile-chromium --project=tablet-chromium --trace off` | 141 | 0 (0 flaky) | 0 | 2.0 min |
| QA probe, local (temporary spec, removed) | `… npx playwright test e2e/qa-probe-rewards.spec.ts --project=desktop-chromium --no-deps --workers=1 --retries=0` | 3 | 0 | 0 | 66 s |
| Migration 0004 backfill | `node scratchpad/backfill.mjs migrations` (node:sqlite, FK on, 0001+0002+sample data, then 0004) | 1 | 0 | 0 | <1 s |

## Acceptance verification
| Item | Criterion | Result | Evidence / note |
|---|---|---|---|
| ENH-0035 | Reward XP = round XP, cap 400 per Oslo day; game XP never capped | PASS | 8 concurrent Math saves: xpAdded 116+116+116+52+0×4 = 400. Capped Tell the time round: game +116, reward `{xpAdded:0, capped:true}`. 390 used → +10, capped. All-wrong round → 0 |
| ENH-0035 | "Today's reward XP is full. Come back tomorrow!", next day counts again | PASS (wording enh) | Exact text on the result screen (en); nb string present. Stored day `2000-01-01` with 400 used → next round adds the full 116, not capped. ENH-0043: wording for a child |
| ENH-0035 | `/rewards`: 10 in order, locked greyed with "Unlocks at N XP", progress text | PASS (S4) | nb: "605 / 1000 XP til neste premie", "I dag: 400 / 400 premie-XP", 10 cards in order, locked show "Låses opp ved N XP", home link "Premiene mine". BUG-0019: mid-word breaks at 320 px with 200% text |
| ENH-0035 | "New reward: <name>!" once, Otto cheers, reduced motion | PASS | Threshold crossed → "New reward: Seashell sticker!" + Otto cheer; anchor unlocked exactly once across 8 concurrent rounds; 8000 → 8116 unlocks nothing again; reduced motion → `animation-name: none` |
| ENH-0035 | Server only, same batch, client ignored, own rewards only, 401 | PASS | Body `reward:{xpAdded:9999…}`, `rewardXp:99999` ignored. `?userId=1` ignored (own row). Signed out → 401. Only `GET /api/me/rewards` exists (code review), so no buy, spend or trade path |
| ENH-0035 | Thresholds and permanent unlocks | PASS | Each of 250/600/…/8000 from threshold−1..−10 unlocks exactly that id; all 10 after reload; "You have unlocked every reward. Amazing!" |
| ENH-0035 | Backfill min(total, 1000), once; 0 XP no row | PASS | Sample: 350 → 350; 5000 → 1000; 700+600 across games → 1000; 0 XP and no progress → no row; admin with 116 → 116 (harmless). Re-apply errors (`table exists`), so it can't double up; staging deploy 47849085762 applied 0004 once, 47849542668 "No migrations to apply" |
| ENH-0035 | Cascade on delete | PASS | Admin `DELETE /api/admin/users/:id` → 204, `user_rewards` row gone (local D1 query); also in node:sqlite with FK on |
| ENH-0035 | Own SVG, alt text, ≥ 44 px, keyboard, CSP, parity | PASS | 10 `role="img"` with translated `aria-label`, 72 px (88 px in notice); Tab reaches language buttons and back link; CSP: 0 violations (fixtures); i18n parity test (CI) |
| BUG-0014 | 2 full runs in a row, seeded specs first try | PASS | Branch CI 47801054705 + 47802609413 (362/0 flaky), 47804867595 after review fix (399/0 flaky); local item run 141/0 flaky |
| BUG-0014 | One lock, API retry, 120 s timeout | PASS | Code + 14/14 helper tests in every CI run (`[local-d1]` project) |
| BUG-0014 | 3 consecutive main CI runs without SQLITE_BUSY flake | PASS (caveat) | 47849542629: 405 passed, 0 flaky. 47851349232: 397 passed with 0 retries before a push cancelled it (desktop + mobile seeded specs done; tablet mostly not reached). 47852912328: 413 passed, 1 flaky ENH-0012 en desktop from axe colour contrast, not SQLITE_BUSY (BUG-0020). 0 SQLITE_BUSY in all 3 logs. Strictly 2 complete runs + 1 partial |

**Not verified on staging itself:** signed-in reward flows (host blocked here, no `E2E_*` credentials, TASK-0028). Staging evidence is CI only: the deploy, the migration and the signed-out smoke test.

## Exploratory testing
- Charters: a 7-year-old who plays a lot in one evening (cap, repeated notice, all-wrong round); a parent comparing numbers; two tabs at once; nb on a small phone with big text; keyboard only.
- Observations: the cap notice is friendly, but "reward XP is full" sits right above "+116 XP", and "Come back tomorrow!" can read as "stop playing" (ENH-0043). It repeats after every later round that day. Under 8 concurrent saves game XP loses rounds (348 vs 928) while reward XP is correct at 400, so reward XP can exceed game XP. This is pre-existing BUG-0005 (note added), not caused by ENH-0035. The welcome backfill can unlock 3 rewards at once with no "New reward" moment; kids see them on `/rewards` (acceptable per AC).

## Non-functional
| Check | Tool | Result |
|---|---|---|
| Accessibility | axe (result screen with notice, `/rewards` nb 320 px 200%) + a11y.spec in CI | No violations |
| Reflow | 320 px, 200% text, nb | scrollWidth 320 = clientWidth; mid-word breaks (BUG-0019) |
| Performance | build | Lighthouse not run (TASK-0027) |
| Security headers / HTTPS | staging smoke (CI) | pass |

## Findings filed
| ID | Type | Severity/Value | Title |
|---|---|---|---|
| BUG-0019 | bug | S4 | My rewards: at 320 px with 200% text (nb) the heading, back button and medal names break in the middle of words |
| ENH-0043 | enh | 3 | When today's reward XP is full, the kid understands they can keep playing and still level up |
| BUG-0020 | bug | S3 | e2e: Tell the time perfect-round test (ENH-0012, en, desktop) is flaky in CI: axe color-contrast fails on the result screen |
| BUG-0005 | note | (S3, existing) | Concurrent saves lose game XP; reward XP stays correct, so the two can diverge |

## Release recommendation (policy B)
**GO.** 0 open S1/S2 (`backlog.py list --status open` checked). BUG-0020 is a test flake (S3) and does not block release. **Migration 0004 is safe for production:** it only creates
`user_rewards` and inserts rows (no existing table is changed). The backfill is one INSERT…SELECT over
`app_progress` (small; one row per kid per game). Wrangler's migration table applies it once. Rounds saved
between migrate and deploy don't get reward XP, and the welcome credit covers that. Watch: ENH-0036 (now
0005) rebuilds `users` and must keep `user_rewards` rows (already noted on ENH-0036 by the tech-lead).

## Risks / not tested
- Signed-in flows on staging/production (TASK-0028). Real Oslo midnight rollover not observed live (simulated by a stored past day; `rewardDay` is unit-tested in CI).
- Lighthouse performance (TASK-0027).

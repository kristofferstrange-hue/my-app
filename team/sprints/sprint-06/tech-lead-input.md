# Sprint 06 — tech-lead input (refinement 2026-12-15)

Base: main 853eda8 (sprint-05 review/retro + sprint-06 plan). All items below are `ready`,
sprint 6, with Given/When/Then in the item (`backlog.py show <ID>`). Every new string: en, nb, fr.

## Scope and points
| ID | Title (short) | Eff | Pts |
|---|---|---|---|
| TASK-0061 | CI e2e in 3 shards (one ci.yml run per commit) | S | 1 |
| BUG-0039 | Fraction bakery: reversed compare duplicate | S | 1 |
| ENH-0048 | Fraction bakery levels 4-5: equal fractions, simplest form | M | 3 |
| ENH-0011 | Tell the time: Match the clock mode (24 h, fr) | L | 5 (was M) |
| ENH-0020 | Daily goal (3 rounds) + days in a row | L | 5 (was S) |
| BUG-0041 | Reward notice fits at 320/200 | S | 1 |
| BUG-0040 | Flag emblems SI / HR / MD | S | 1 |
| ENH-0054 | One leave button on "could not save" | S | 1 |
| BUG-0022 + BUG-0030 | Shared non-sticky "Got it" for all games | S+S | 2 |

Total 20 (capacity 20). If time runs short, cut ENH-0020's host notice last, not the tests.

## Key decisions
- **TASK-0061:** shard, not just raise the timeout. A 3-shard matrix inside `ci.yml` + a final
  `E2E` job (`needs`, `if: always()`); still one ci.yml run per commit, so the release guard is
  unchanged. Public repo: runner minutes are free; never split e2e into another workflow file.
- **ENH-0020:** new table `user_daily_goal` (migration **0007**, the only migration this sprint),
  additive and rollback-safe, written atomically in the round's D1 batch. Oslo day = `rewardDay`.
  A round counts when `xpAwarded > 0`. Goal fixed at 3. Shown on home + a one-time notice in
  `AppHost` (no game changes). No countdown, no "streak lost", no 0 shown.
- **ENH-0054:** drop the game's own "Back to the start page" on the error screen; the host's
  "Back to menu" (with confirm) is the only leave button there.
- **BUG-0022/0030:** "Got it" is no longer sticky; it sits after the explanation in the flow.
  Focus goes to the explanation region (preventScroll) so the picture stays in view (BUG-0012),
  next Tab = "Got it". One shared `.game-got-it` rule + helper; a conventions test bans
  `position: sticky|fixed` in `src/apps/**/*.css`.
- **Working agreement:** every new layout ships fixed-seed (pinned page clock) 320 px / 200 % e2e
  in en/nb/fr with `expectWholeWords` + `expectButtonsFit`. Games keep `setRoundInProgress`
  semantics (false on pickers/result, true from first answer through the error screen).
  Each agent removes its scratchpad worktree (or node_modules + build output) after handoff;
  the tech-lead removes the developer's worktree after merging.

## Batches, file ownership, branches, ports
`E2E_PORT` as below; `CLOUDFLARE_DEV_REGISTRY_PATH` = a folder in the agent's own scratchpad.

**Batch 1 (in parallel, start now):**
| Branch | Item | Owner | Port | Owns (only these) |
|---|---|---|---|---|
| `chore/TASK-0061-e2e-shards` | TASK-0061 | devops | 4511 | `.github/workflows/ci.yml`, the CI paragraph in `docs/runbook.md` |
| `fix/BUG-0039-compare-dup`, then `feat/ENH-0048-equal-fractions` | BUG-0039, ENH-0048 | dev A | 4512 | `src/apps/fraction-bakery/**`, `e2e/fraction-bakery.spec.ts` |
| `feat/ENH-0011-match-clock` | ENH-0011 | dev B | 4513 | `src/apps/tell-time/**`, `e2e/tell-time.spec.ts` |
| `feat/ENH-0020-daily-goal` | ENH-0020 | dev C | 4514 | new `migrations/0007_user_daily_goal.sql`, new `src/shared/daily-goal.ts`, new `src/worker/db/daily-goal.ts`, new migration test, `src/worker/routes/apps.ts`, `src/worker/routes/me.ts` (+ tests), `src/apps/types.ts`, `src/client/pages/AppHost.tsx`, `src/client/pages/HomePage.tsx` (+ tests), new `src/client/components/home/DailyGoal*.tsx`, `home.css`, `src/client/api.ts` (one fetch helper if needed), `src/client/i18n/{en,nb,fr}/home.json`, new `e2e/daily-goal.spec.ts`, the home lines in `e2e/language.spec.ts` / `e2e/layout.spec.ts` |
| `fix/BUG-0041-reward-notice`, then `fix/BUG-0040-flag-emblems` | BUG-0041, BUG-0040 | dev D | 4515 | `src/client/components/rewards/RewardNotice.tsx` (+test), `rewards.css`, new `e2e/reward-notice.spec.ts`; then `src/apps/world-trip/data/flags.ts` (+test) |

**Batch 2 (start when ENH-0011 and ENH-0048 are on main):**
| Branch | Item | Owner | Port | Owns |
|---|---|---|---|---|
| `feat/ENH-0054-error-leave`, then `fix/BUG-0022-got-it` | ENH-0054, then BUG-0022 + BUG-0030 | one developer, in that order | 4517 / 4518 | ENH-0054: error branch of the 5 `src/apps/*/client/App.tsx` (+ App tests), `e2e/back-to-menu.spec.ts`. BUG-0022: `src/client/components/game/**`, got-it rules in the 5 games' css, got-it/focus lines in the 5 App.tsx (+ tests), `src/apps/conventions.test.ts`, got-it cases in the 5 game e2e specs |

Nobody else edits `AppHost.tsx`, `src/apps/types.ts`, `migrations/` (ENH-0020 only) or
`src/client/components/game/` (BUG-0022 only). Only the Scrum Master or tech-lead files backlog
items. CHANGELOG.md: every branch adds one line; the tech-lead resolves that conflict at merge.
Port 4516 and 4519 are spare.

## Merge order
1. **TASK-0061 first**, alone, and wait for its CI on main to be green (per-shard times noted)
   before any other merge.
2. Then as they pass review: BUG-0039 -> ENH-0048; BUG-0041; BUG-0040; ENH-0011; ENH-0020.
3. Batch 2: ENH-0054, then BUG-0022/0030 (last, touches all 5 games).
One push per merge with bookkeeping folded in.

## Risks
- **QA on staging needs accounts:** staging has 0 admins since the test accounts were deleted
  (TASK-0061 log). Devops must restore a staging admin + a test kid via the runbook's local
  bootstrap path before the first item reaches `in-test`. Flagged to the Scrum Master.
- ENH-0011 and ENH-0020 are the largest items; e2e time grows with their fixed-seed suites,
  which is why TASK-0061 lands first.
- Rollback: ENH-0020's table and ENH-0011's stored data must stay readable/ignorable by
  v0.12.x (in the ACs).

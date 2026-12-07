# Sprint 03 — plan

- **Goal:** Kids get a second game (math: + and − within 20), stickers and medals to earn with XP, and Tell the time in French; the parent can manage accounts and see each kid's progress.
- **Capacity:** 20 points (last velocity: 20 committed + unplanned work)
- **Approved by human:** yes — 2026-12-07

## Committed
| ID | Title | Pts | Owner | Why now |
|---|---|---|---|---|
| ENH-0008 | Admin: edit, reset PIN, unlock, delete a user | 3 | developer | Stakeholder priority; prerequisite for PIN_PEPPER rotation |
| ENH-0018 | Admin: each kid's games, last played, level | 1 | developer | Stakeholder priority |
| ENH-0015 | Math game slice 1: + and − within 20 | 5 | developer | New game; stakeholder wants more apps fast |
| ENH-0035 | Reward track: stickers and medals for reward XP | 3 | developer | Stakeholder priority (motivation) |
| ENH-0036 | French platform (UI, settings, DB) | 3 | developer | Stakeholder priority; hidden until ENH-0041 + TASK-0046 |
| ENH-0041 | Tell the time in French | 3 | developer | French needs a game to practise in |
| TASK-0046 | French wording check by a French speaker | 1 | human/QA | No native speaker on team |
| BUG-0014 | e2e seed timeouts / SQLITE_BUSY | 1 | developer | Flaky tests slow every merge |

## Stretch
| ID | Title | Pts |
|---|---|---|
| ENH-0030 | Sounds and music | 3 |
| TASK-0045 | Robust smoke job (slow apt mirror) | 1 |
| ENH-0037 | "Too fast to count" line on result screen | 1 |
| ENH-0040 | Otto outfits on the reward track | 3 |
| ENH-0038 | Math slice 2: tables and division | 3 |

## Risks & dependencies
See `tech-lead-input.md`. Main: French migration rebuilds `users` (data-loss risk; safe order + restore point);
migration numbers 0003 (ENH-0036) / 0004 (ENH-0035); ENH-0015 moves shared scoring code, so it merges early;
ENH-0008 + ENH-0018 share admin files (one developer, in sequence).

## Decisions from the human
- 2026-12-07: plan approved as proposed. French (ENH-0041 + TASK-0046) before sounds (ENH-0030 stays stretch).
- 2026-12-07: the stakeholder has a French-speaking contact for TASK-0046 once French is on staging.
- 2026-12-07: account requests are still wanted: kids can ask for an account, an admin must approve before they can sign in (ENH-0006 + ENH-0009, sprint 4 candidates).
- 2026-12-07: the team may create its own branches (feat/fix/chore) and merge to `main` (staging). Production still needs the human's go per release policy.
- 2026-12-07 (SM, under the stakeholder's delegation "make the right calls"): French migration ships without a staging row-count rehearsal workflow (that needed new secret access and was blocked). Safety comes from the row-count migration tests and D1's automatic 30-day Time Travel restore. French goes in after the rewards migration (0004) as 0005.
- 2026-12-07: stakeholder: release French now (ENH-0036 + ENH-0041), without waiting for the wording check; their French-speaking contact checks it live on production (TASK-0046 after release). No staging-only gate for French. This is also the stakeholder's go to release French to production once QA says GO.

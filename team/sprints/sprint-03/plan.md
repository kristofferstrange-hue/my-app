# Sprint 03 — plan

- **Goal:** Kids get a second game (math: + and − within 20), stickers and medals to earn with XP, and Tell the time in French; the parent can manage accounts and see each kid's progress.
- **Capacity:** 20 points (last velocity: 20 committed + unplanned work)
- **Approved by human:** pending — 2026-12-07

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
_(pending)_

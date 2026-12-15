# Sprint 06 — plan

**Goal:** Faster, reliable CI, and more to learn: Fraction bakery equal fractions, Tell the time digital↔analog matching, and a daily goal with streak across all games.

## Committed
| ID | Title | Why |
|---|---|---|
| TASK-0061 | CI e2e at its 20-min timeout: shard / raise limit | Any new spec turns CI red; first |
| ENH-0048 | Fraction bakery: equal fractions and simplest form | Next slice of the newest game, value 4 |
| ENH-0011 | Tell the time: match a digital time to the analog clock | Value 4, long carry-over |
| ENH-0020 | Daily goal and streak across all games | Motivation across games |
| BUG-0041 | Result screen "New reward" notice overflows at 320/200 | Only open S3 |
| BUG-0040 | Flag emblems: Slovenia stars, Croatia chequers, Moldova eagle | Correctness in a learning game |
| BUG-0022 + BUG-0030 | Sticky "Got it" covers feedback (Math, Pattern hunt) | Shared fix, recurring QA finding |
| ENH-0054 + BUG-0039 | Small fixes: could-not-save leave confirm; reversed compare duplicate | Small, finish what sprint 5 started |

## Stretch
ENH-0049 (Fraction bakery percent/decimals), ENH-0052 (World trip map of Europe), TASK-0059 (private admin-code delivery).

## Risks
- CI time: TASK-0061 must land before new e2e specs.
- Daily goal/streak may need a migration: additive only, rollback-safe.

## Decision log
- 2026-12-15: Human: "Go ahead with the next sprint, just let me know when you need the release ready." Plan approved under the standing delegation.

# Sprint 04 — review

- **Goal met:** yes — account requests, Otto outfits, kind messages and math to 100/1000 all shipped, plus two new games (World trip, Pattern hunt).
- **Velocity:** all 9 committed items done + 2 stretch games (ENH-0045, ENH-0046) + large-text follow-ups. Stretch ENH-0023, ENH-0024 not started.
- **Staging:** https://skillquest-staging.eikeli.workers.dev · **Production:** https://skillquest.eikeli.workers.dev — v0.11.0 (d74773d, 2026-12-08, migration 0006) and v0.11.1 (29fa306, 2026-12-09, no migrations)
- **Test reports:** `team/test-reports/2026-12-08-sprint-04-batch1.md`, `-batch2.md`, `-rc.md` (GO d74773d), `-closing.md` (GO 29fa306)

## Done
| ID | Title |
|---|---|
| ENH-0006 | Kids ask for an account, parent approves |
| ENH-0009 | Admin approves/rejects account requests |
| ENH-0043 | Reward-XP-full message: keep playing, still level up |
| ENH-0037 | Result screen explains "too fast to count" |
| ENH-0039 | Math within 100 and 1000 |
| ENH-0040 | Otto outfits (migration 0006) |
| ENH-0045 | World trip (stretch) |
| ENH-0046 | Pattern hunt (stretch) |
| BUG-0019, BUG-0021, BUG-0025, TASK-0051 | Mid-word splits at 320 px / 200 % text |
| BUG-0013, BUG-0023, BUG-0026, BUG-0027, BUG-0028, BUG-0031, BUG-0032, BUG-0036 | Large-text layout fixes in all games |
| TASK-0050, TASK-0055 | Flaky e2e tests fixed (root cause) |

## Not done (returned to backlog)
| ID | Title | Reason |
|---|---|---|
| ENH-0023 | "Give this to your child" card | Stretch, no capacity after large-text work |
| ENH-0024 | Rate-limit game results | Stretch, no capacity |

## Quality
Open bugs S1/S2/S3/S4: 0/0/0/12 · CI 574 e2e green, 0 flaky. New this sprint: BUG-0027..0037, TASK-0053..0055, ENH-0053 (human: back-to-menu button).

## Input for next planning
ENH-0053 back-to-menu (human), ENH-0044 Fraction bakery, ENH-0051/0052 World trip slices, ENH-0020 daily goal/streak, BUG-0037/0029 World trip names, TASK-0053 CI cost.

## Release decision
Released v0.11.0 and v0.11.1 on the human's tags. Production smoke 11/11 both times.

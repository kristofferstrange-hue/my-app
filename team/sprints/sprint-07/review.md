# Sprint 07 — review

- **Goal met:** yes. In-app reporting (ENH-0057), the round saves only once (BUG-0044), and the new game Measuring lab (ENH-0058) are all live.
- **Velocity:** 25 points done. The 20 committed points are done, plus the stretch items ENH-0049 (3) and ENH-0024 (1), plus TASK-0063 (1), which was pulled in. Capacity was 22.
- **Staging:** green at `231cf7a` (Deploy staging run 50143992615). **Production:** v0.14.0 from `231cf7a`, Deploy production run 51945045403, Worker version `31444e77-0152-41a7-bf06-f1b504747819`, migrations 0008 and 0009 applied, smoke 11/11 (2026-12-26).
- **Test report:** `team/test-reports/2026-12-17-sprint-07-rc.md`, verdict GO.

## Done
| ID | Title | Pts |
|---|---|---|
| ENH-0057 | Report a bug or idea from inside the app | 5 |
| ENH-0058 | New game: Measuring lab | 5 |
| BUG-0044 | A round could be saved twice | 3 |
| ENH-0049 | Fraction bakery levels 6–7 (percent and decimals) | 3 |
| BUG-0043 | Match the clock: no word split at 200 % text | 1 |
| ENH-0056 | Focus on "Try again" after a failed save | 1 |
| ENH-0055 | Games use their own text styles (`.hello p`) | 1 |
| ENH-0024 | Limit on saved rounds per minute | 1 |
| TASK-0012 | Hourly uptime check | 1 |
| TASK-0026 | Node engines | 1 |
| TASK-0035 | Admin authorization matrix test | 1 |
| TASK-0054 | Docs up to date | 1 |
| TASK-0063 | Runbook rollback lines | 1 |

## Not done (returned to backlog)
None.

## Quality
- Tests: 964 e2e passed (0 failed) and 2104 vitest passed. Rolling back to v0.13.0 on 0008 and 0009 was verified.
- Open bugs: S1 0, S2 0, S3 1 (BUG-0045), S4 10.
- New this sprint:
  - Bugs: BUG-0045, BUG-0046, BUG-0047, BUG-0048. BUG-0049 was closed as a duplicate of BUG-0045.
  - Enhancements: ENH-0059, ENH-0060, ENH-0061.
  - Tasks: TASK-0062, TASK-0063, TASK-0064.

## Input for next planning
- BUG-0045 (S3): the deploy logs print the prod and staging URLs. This was confirmed again on the v0.14.0 run (BUG-0049). The fix is `::add-mask::`.
- ENH-0060 and ENH-0059: show the designed big numbers in Measuring lab and Match the clock.
- BUG-0047 and BUG-0048: small layout and admin fixes. TASK-0064: architecture rate-limit table.
- ENH-0061: the main bundle is now 143.7 KB gzip. Load each game's texts lazily.
- Dependabot: the Cloudflare bump PR fails CI (run 50820020825), and there is 1 low Dependabot alert.
- TASK-0046: the French check. Two Measuring lab phrases still need a French speaker.

## Release decision
- Recommendation: release, because QA gave a GO, there are no S1 or S2 bugs, and rollback was verified.
- Human decision: published v0.14.0 on 2026-12-26.

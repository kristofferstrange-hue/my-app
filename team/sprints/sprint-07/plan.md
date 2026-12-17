# Sprint 07 plan

**Goal:** kids and the parent can tell us about bugs and ideas from inside the app (ENH-0057), results never save twice
(BUG-0044), and a new game, Measuring lab (ENH-0058).

Approved by the Scrum Master under the stakeholder's standing delegation ("don't ask me, just get it done").
Capacity 22 (sprint 06 velocity). Details, batches, ports, file ownership and merge order:
`team/sprints/sprint-07/tech-lead-input.md`.

## Committed (20 pts)
| ID | Title | Pts |
|---|---|---|
| ENH-0057 | In-app "Tell us" report (stakeholder request) | 5 |
| ENH-0058 | New game: Measuring lab | 5 |
| BUG-0044 | S3: lost reply + Try again saves a round twice (idempotency key) | 3 |
| BUG-0043 | S4: Match the clock large-text split (nb) / fr tag width | 1 |
| ENH-0056 | Focus on Try again on the could-not-save screen | 1 |
| ENH-0055 | `.hello p` no longer overrides game styles | 1 |
| TASK-0035 | Admin authz matrix test from the real route list | 1 |
| TASK-0012 | Hourly production uptime check | 1 |
| TASK-0026 | package.json engines: Node >= 22.22.0 | 1 |
| TASK-0054 | Docs catch-up (README, user guide) | 1 |

## Stretch (4 pts)
ENH-0049 Fraction bakery percent and decimals (3), ENH-0024 results rate limit (1).

## Risks
Two migrations (0008, 0009) in one sprint, so the RC must test rollback to v0.13.0 with both applied. Kid free text must never
reach logs or job summaries (public repo). Main owner per the sprint 06 retro rule.

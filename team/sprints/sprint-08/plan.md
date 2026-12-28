# Sprint 08 plan

**Goal:** kids earn badges across all games (ENH-0017), set the clock hands themselves (ENH-0019), and get a new
planning game, Robot route (ENH-0062). The public deploy logs stop showing the app's address (BUG-0045).

Approved by the Scrum Master on 2026-12-28 under the stakeholder's standing delegation ("don't ask me, just get it done").
Capacity 22 (sprint 07 delivered 25). Refined 2026-12-28: BUG-0045 went from 1 to 3 points, so 24 are committed.
If something must go: ENH-0060 first, then TASK-0064. Order and ownership: `tech-lead-input.md`.

## Committed (24 pts)
| ID | Title | Pts |
|---|---|---|
| BUG-0045 | S3: deploy logs show the app address (first) | 3 |
| ENH-0062 | New game: Robot route | 5 |
| ENH-0017 | Badges for milestones across all games | 3 |
| ENH-0019 | Tell the time: set the clock hands myself | 3 |
| ENH-0061 | Faster first page: load each game's texts when needed | 3 |
| ENH-0023 | "Give this to your child" card after creating a kid | 1 |
| ENH-0059 | Match the clock: digital time at its designed size | 1 |
| ENH-0060 | Measuring lab: the sum at its designed size | 1 |
| BUG-0047 | S4: Fraction bakery level 7 word split | 1 |
| BUG-0048 | S4: admin "Reports (0)" while loading or after an error | 1 |
| TASK-0065 | Dependabot updates, including the red Cloudflare group | 1 |
| TASK-0064 | Architecture rate-limit table | 1 |

## Stretch (4 pts)
ENH-0033 Practise my tricky times (3), BUG-0046 sound settings on a reused user id (1).

## Not taken, and why
Several small tooling and docs tasks score higher in `backlog.py plan` because of their age and size. They wait: this sprint
favours what kids notice. TASK-0046 (French check) waits for the stakeholder's contact.

## Risks
- ENH-0061 changes how every game loads its texts, so it conflicts with the new game and with ENH-0019. The tech lead sets the order.
- Badges probably need a migration: rollback to v0.14.0 must be tested, with a runbook line at merge (retro 07).
- Shared CSS or shared game components need the full e2e at merge (retro 07).

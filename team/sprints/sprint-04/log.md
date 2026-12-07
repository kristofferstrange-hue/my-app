# Sprint 04 — log

## Handoff — tech-lead — refinement (ENH-0006, ENH-0009, ENH-0040, ENH-0043, ENH-0037, BUG-0019, BUG-0021, ENH-0039, ENH-0024, ENH-0023, TASK-0050)
Outcome: done
Changed: branch chore/sprint-04-refinement; the 11 items above are refined and `ready` (via backlog.py); team/sprints/sprint-04/tech-lead-input.md
Re-estimates: ENH-0040 M → L; ENH-0006/0009 value 4 → 5; ENH-0024 value 3 → 2
Recommended: committed 19 = ENH-0006, ENH-0009, ENH-0040, ENH-0043, ENH-0037, ENH-0039, BUG-0019, BUG-0021, TASK-0050; stretch ENH-0023, ENH-0024
Migrations: 0006 (ENH-0040, additive column); no migration for account requests (table and DB layer already on main)
Tests: none run (refinement only)
New backlog items: none
Blockers / needs from human: please tag v0.10.0 at 234e284 before the sprint-04 release, so the database updates go out one release at a time.
Retro note: account-request DB layer and the rate-limit key built in sprint 01 make ENH-0006/0009 smaller than they look.

## Handoff — developer — ENH-0039
Outcome: done (in-review)
Changed: branch feat/ENH-0039-math-100 — src/apps/math/** (levels 9-11, MAX_LEVEL 11, split explanation, en/nb/fr), e2e/math.spec.ts, CHANGELOG, runbook rollback line, sprint-03 french-check "Sprint 04"
Tests: npm test 1144/1144 unit + scripts green; lint, typecheck, build green; e2e math + layout on all projects with DejaVu fonts 78/78
New backlog items: none
Blockers / needs from human: none
Retro note: random draw + one classifier (bigLevelOf) kept client generator and server check in lockstep.

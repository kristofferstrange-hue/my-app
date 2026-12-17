# Sprint 07 — log

## Handoff — tech-lead — planning input (ENH-0057, ENH-0058, BUG-0044, BUG-0043, ENH-0056, ENH-0055, TASK-0012, TASK-0054)
Outcome: done
Changed: team/backlog (8 items refined to ready, ENH-0058 filed), team/sprints/sprint-07/tech-lead-input.md
Tests: none (planning only); backlog.py plan/board parse OK
New backlog items: ENH-0058 (new game Measuring lab, L, value 4)
Capacity: 22 (sprint 06 velocity). Committed 20: ENH-0057 5, ENH-0058 5, BUG-0044 3, BUG-0043 1, ENH-0056 1, ENH-0055 1, TASK-0035 1, TASK-0012 1, TASK-0026 1, TASK-0054 1. Stretch 4: ENH-0049 3, ENH-0024 1.
Blockers / needs from human: none
Retro note: Fixing migration numbers and merge order at planning removes the riskiest merge conflict before it exists.

## Handoff — devops-engineer — TASK-0026
Outcome: done
Changed: branch `chore/TASK-0026-node-engines`: package.json (engines.node `>=22.22.0`), package-lock.json (root `engines` mirror only), docs/development.md (prerequisites), CHANGELOG.md, team/backlog/TASK-0026.md. `.nvmrc` already existed with `22` (latest 22.x) and satisfies the minimum, so it is unchanged.
Tests: npm run lint pass; npm run test:scripts 83/83 pass (Node 22.23.5)
New backlog items: none
Blockers / needs from human: none
Retro note: The worktree path name `wt` was taken by another agent; per-item worktree names avoid that.

## Handoff — tech-lead — TASK-0026 (review + merge)
Outcome: done
Changed: main f2f2e81 (squash of chore/TASK-0026-node-engines @ eaa6c1e); TASK-0026 → in-test
Tests: lint pass; test:scripts 83/83; vitest 1857/1857; build pass (Node 22.23.5). CI setup-node resolves 22.23.5 from `.nvmrc` 22, meets >=22.22.0.
New backlog items: none
Blockers / needs from human: none
Main owner: tech-lead until CI on this push is green.
Retro note: Branch CI had already run lint/unit/build on the head, so the merge risk was low.

## Handoff — developer (dev A) — BUG-0044
Outcome: done (in-review)
Changed: branch `fix/BUG-0044-round-key`: migrations/0008_app_results_round_key.sql (+migration-0008.test.ts), src/worker/routes/apps.ts, src/worker/db/progress.ts, AppHost.tsx submitResult (+tests), e2e/save-retry.spec.ts, CHANGELOG
Outside my files: src/worker/db/schema.test.ts (app_results column list gains round_key; needed for green)
Note: api() cannot send headers and api.ts is ENH-0057's, so AppHost has a small postResult() fetch; tech-lead may fold a `headers` option into api() later
Tests: lint, typecheck OK; vitest 1897/1897; test:scripts 83/83; e2e save-retry, back-to-menu, daily-goal, math, home-new, apps, reward-notice, session-ended, csp on 3 projects: 222/222
New backlog items: none
Blockers / needs from human: none. QA: rollback to v0.13.0 on local D1 with 0008 applied
Retro note: A Proxy around env.DB made the constraint-race path deterministic in a unit test.

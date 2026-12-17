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

## Handoff — tech-writer — TASK-0054
Outcome: done (status in-review)
Changed: README.md, docs/user-guide.md, docs/admin-guide.md, CHANGELOG.md, team/backlog/TASK-0054.md on `chore/TASK-0054-docs-catch-up`
Tests: docs only; *.md is in .prettierignore, so no lint applies. Every statement checked against code on 461d213
New backlog items: none
Blockers / needs from human: none. Runbook "Login is rate-limited" left to devops (TASK-0012)
Retro note: Code comments with item IDs (admin.ts, UserList.tsx, audio/settings.ts) made checking facts fast.

## Handoff — tech-lead — TASK-0054 (review + merge)
Outcome: done
Changed: main 3b9115c (squash of chore/TASK-0054-docs-catch-up @ 9a0d8f7); TASK-0054 → in-test. CHANGELOG and log conflicts resolved keeping both sides.
Tests: lint pass; test:scripts 83/83. Docs only (paths-ignored, no CI/staging run expected). Claims spot-checked against code.
New backlog items: none
Blockers / needs from human: none
Retro note: Docs that cite the i18n key or constant make spot-checks a one-grep job.

## Handoff — developer (dev D) — BUG-0043
Outcome: done
Changed: branch fix/BUG-0043-tell-time-wrap: src/apps/tell-time/client/tell-time.css, e2e/tell-time.spec.ts, CHANGELOG.md, team/backlog/BUG-0043.md
Root cause: `.tt-why__hour24` is a `p`, so the global `.hello p` (1.125rem) beat its 7.5vw cap (ENH-0055). Also "Horloge" spilled 2 px in the right clock at 375/200.
Tests: lint, typecheck pass; unit 1857/1857 + scripts 83/83; e2e tell-time + layout + a11y + mascot + language on 3 projects 255/255, 0 flaky (CI mode, CI fonts). New test was red before the fix. Normal-text screenshots at 1280/820/375 pixel-identical before and after.
New backlog items: none
Blockers / needs from human: none
Retro note: The "cap doesn't hold" symptom was the `.hello p` specificity bug again; flipping the live rule in the browser finds these quickly.

# Sprint 06 — log

## Handoff — tech-lead — refinement (TASK-0061, ENH-0048, ENH-0011, ENH-0020, BUG-0041, BUG-0040, BUG-0022, BUG-0030, ENH-0054, BUG-0039)
Outcome: done
Changed: main fast-forwarded to 853eda8 (sprint-06 plan) + refinement commit: 10 backlog items, `team/sprints/sprint-06/tech-lead-input.md`, this log.
Tests: none (team/ files only; paths-ignore skips CI).
New backlog items: none
Blockers / needs from human: none. Risk for SM: staging has 0 admins; devops must bootstrap a staging admin + test kid before QA.
Retro note: Re-refining old items (ENH-0011) against current main caught missing fr, rollback and setRoundInProgress gaps.

## Handoff — developer — ENH-0020
Outcome: done (in-review)
Changed: branch `feat/ENH-0020-daily-goal` (from origin/main 5bfa450): new `migrations/0007_user_daily_goal.sql`, `src/shared/daily-goal.ts`, `src/worker/db/daily-goal.ts`, `GET /api/me/daily-goal`, `dailyGoal?` on the results answer (`src/apps/types.ts`), home card `DailyGoal.tsx` + host `DailyGoalNotice.tsx`, home.css, en/nb/fr `home.json`, `e2e/daily-goal.spec.ts`, home lines in layout/language specs, runbook migration + rollback, CHANGELOG, fr rows in sprint-03 french-check. No game code touched.
Tests: lint, typecheck, build OK; vitest 1685/1685 (105 files); test:scripts 82/82; e2e daily-goal 45/45 on 3 projects; e2e home, home-new, rewards, back-to-menu, layout, language, a11y + all 5 game specs on 3 projects with CI fonts: 375 passed, 21 skipped, 0 failed.
New backlog items: none
Blockers / needs from human: none. For SM/tech-lead: AC1 wants "0 of 3 rounds today" while the description says "no number 0 shown"; I followed the AC (0 is never shown for days in a row). Added key `dailyGoal.reached` (notice text) and fr `progress_one` ("1 partie"), both in the french-check.
Retro note: Two exact-shape route tests (apps, apps-preview) needed the new `dailyGoal` field added; the 320/200 e2e caught "reached!" breaking mid-word in the notice before review.

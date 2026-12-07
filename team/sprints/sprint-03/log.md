# Sprint 03 — log

## Handoff — tech-lead — refinement: ENH-0008 ENH-0018 ENH-0015 ENH-0035 ENH-0036 ENH-0037 ENH-0030 TASK-0045 BUG-0014
Outcome: done
Changed: branch `chore/sprint-03-refinement` (local, not pushed): team/backlog/*, team/sprints/sprint-03/{tech-lead-input.md,log.md}
Estimates: ENH-0008 M, ENH-0018 S, ENH-0015 L (slice 1: +/- within 20), ENH-0035 M (reward track), ENH-0036 M (fr platform), ENH-0041 M (tell-time fr), TASK-0046 S (fr check), BUG-0014 S, ENH-0030 M, TASK-0045 S, ENH-0037 S, ENH-0040 M, ENH-0038 M, ENH-0039 M
Committed (20): ENH-0008, ENH-0018, ENH-0015, ENH-0035, ENH-0036, ENH-0041, TASK-0046, BUG-0014
Stretch: ENH-0030, TASK-0045, ENH-0037, ENH-0040, ENH-0038
Tests: none run (refinement only)
New backlog items: ENH-0038, ENH-0039 (math slices), ENH-0040 (Otto outfits), ENH-0041 (tell-time fr), TASK-0046 (fr check)
Blockers / needs from human: TASK-0046 needs someone who speaks French to check a one-page list of sentences (about 15 minutes) once French is on the test site.
Retro note: the CLI has only set/note, so the acceptance criteria live in log notes; the empty item templates still show "Given / When / Then".

## Handoff — developer — ENH-0008
Outcome: done (in-review)
Changed: branch `feat/ENH-0008-admin-edit`: PATCH/DELETE `/api/admin/users/:id`, POST `.../unlock` (routes/admin.ts, new db/adminUsers.ts, guards in one D1 batch); `lockedUntil` in the admin list; codes CANNOT_DELETE_SELF, LAST_ADMIN; Edit/Unlock/Delete + native `<dialog>`s; en/nb; CHANGELOG. No migration, runbook unchanged.
Tests: lint, typecheck, build green; `npm test` 917 vitest + 46 script tests pass; e2e admin-users.spec (+layout.spec) on desktop/mobile/tablet: 71 + 23 pass.
New backlog items: none
Blockers / needs from human: none. Merge notes: ENH-0036 must add `fr` texts for the 2 new `common.errors` codes; existing admin.test key-list now includes `lockedUntil` (contract change).
Retro note: local Playwright 1.65 wants chromium-1255 but the sandbox has 1243; ran with PLAYWRIGHT_BROWSERS_PATH pointing at a scratch dir of symlinks (no install).

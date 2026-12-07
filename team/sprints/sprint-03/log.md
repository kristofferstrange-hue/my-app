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

## Handoff — developer — ENH-0015
Outcome: done (all 5 levels; nothing deferred to ENH-0038)
Changed: branch `feat/ENH-0015-math` (code at e56e4fd): new `src/apps/math/**`, `src/shared/game/{levels,scoring}.ts`, tell-time `logic/{scoring,levels,summary}.ts` now delegate to it (no behaviour change), one line in `src/apps/registry.ts`, `e2e/math.spec.ts`, CHANGELOG
Tests: lint + typecheck + build green; `npm test` 900/900 vitest + 46/46 scripts (tell-time 212 unchanged); e2e/math.spec.ts 9/9 on desktop/mobile/tablet (+ setup projects 11/11)
New backlog items: none
Blockers / needs from human: none
Notes: Math is released everywhere (not preview-only), so the home page now shows 2 cards. The shared Otto line "Let's look at the hands" is clock-specific, so math uses its own 3 gentle lines for wrong answers (suggest moving game-specific lines out of `mascot.json`). Local e2e: the sandbox's Chromium (1243) does not match Playwright 1.65 (1255); I ran with an uncommitted wrapper config setting `launchOptions.executablePath` to the pre-installed headless shell.
Retro note: tell-time's clean split of scoring/levels made the shared extraction a thin re-export with zero test edits.

## Handoff — tech-lead — ENH-0015 review
Outcome: done. Review PASS, squash-merged to `main`, ENH-0015 → in-test, branch `feat/ENH-0015-math` deleted.
Tests: lint + typecheck OK; vitest 900/900 (tell-time tests unchanged); branch CI d408b5c green (unit + e2e).
New backlog items: none (Chromium 1243/1255 mismatch is sandbox-only, CI e2e green)
Blockers / needs from human: none
Retro note: thin re-export of tell-time scoring/levels made the shared extraction easy to verify.

## Handoff — developer — ENH-0008
Outcome: done (in-review)
Changed: branch `feat/ENH-0008-admin-edit`: PATCH/DELETE `/api/admin/users/:id`, POST `.../unlock` (routes/admin.ts, new db/adminUsers.ts, guards in one D1 batch); `lockedUntil` in the admin list; codes CANNOT_DELETE_SELF, LAST_ADMIN; Edit/Unlock/Delete + native `<dialog>`s; en/nb; CHANGELOG. No migration, runbook unchanged.
Tests: lint, typecheck, build green; `npm test` 917 vitest + 46 script tests pass; e2e admin-users.spec (+layout.spec) on desktop/mobile/tablet: 71 + 23 pass.
New backlog items: none
Blockers / needs from human: none. Merge notes: ENH-0036 must add `fr` texts for the 2 new `common.errors` codes; existing admin.test key-list now includes `lockedUntil` (contract change).
Retro note: local Playwright 1.65 wants chromium-1255 but the sandbox has 1243; ran with PLAYWRIGHT_BROWSERS_PATH pointing at a scratch dir of symlinks (no install).

## Handoff — tech-lead — ENH-0008 review
Outcome: done. Review PASS, rebased on ENH-0015 (CHANGELOG + log kept both sides), squash-merged to `main` as `ENH-0008: Admin: edit or delete a user`; ENH-0008 → in-test; branch `feat/ENH-0008-admin-edit` deleted.
Tests: lint + typecheck OK; vitest 947/947 + scripts 46/46; e2e admin-users.spec desktop/mobile/tablet 71/71 (local, Chromium 1243 via symlinked PLAYWRIGHT_BROWSERS_PATH).
Review: last-admin guard in the UPDATE/DELETE WHERE, session + lock deletes gated on the new salted hash, all in one D1 batch; learner 403 / signed-out 401 / CSRF on all 3 new routes; native `<dialog>` showModal (focus trap, Escape, Cancel autofocus).
New backlog items: none
Blockers / needs from human: none. ENH-0036 must add `fr` for CANNOT_DELETE_SELF / LAST_ADMIN and handle fr in the admin form.
Retro note: conditional writes keyed on a fresh salted hash make "did the guarded UPDATE happen" checkable inside one batch.

## Handoff — developer — BUG-0014
Outcome: done (in-review)
Changed: branch `fix/BUG-0014-e2e-seed`: e2e/helpers/local-d1.ts (cross-worker mkdir lock around every wrangler write; `retryOnServerError` 500/503), new e2e/helpers/seed.ts (`seedLearner`/`deleteLearner`/`signInAsAdmin`/`SEEDED_TIMEOUT_MS`, takes `appId`, for math ENH-0015), e2e/tell-time.spec.ts (5 seeded describes: timeout 120 s, use the shared helper), e2e/helpers/local-d1.test.ts (+6 unit tests)
Tests: lint + typecheck green. Local tell-time x 3 projects, 2 runs: every seeded test first-try green except ENH-0012 (axe color-contrast, sandbox-only: same failure on main's e2e code with the sandbox's older Chromium 1243). Branch CI full run 47801054705: 362 passed, 0 flaky, 0 failed; CI 47802609413: 362 passed, 0 flaky (2 full runs in a row).
New backlog items: none (proposed: task "sandbox Chromium 1243 vs Playwright 1.65.1 (1255): axe color-contrast fails ENH-0012 locally")
Blockers / needs from human: none. Main-CI "3 runs without SQLITE_BUSY" AC can only be checked after merge.
Retro note: sandbox browsers do not match Playwright 1.65.1; PLAYWRIGHT_BROWSERS_PATH pointing at a symlinked 1255 -> 1243 copy in the scratchpad works without installing.

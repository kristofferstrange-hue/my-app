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

## Handoff — developer — ENH-0035
Outcome: done
Changed: branch `feat/ENH-0035-rewards`: `migrations/0004_user_rewards.sql`, `src/shared/rewards.ts`, `src/worker/db/rewards.ts`, hook in `src/worker/routes/apps.ts` (+ `extra` stmts in `saveResult`), `GET /api/me/rewards` in `me.ts`, `/rewards` page, home link, `RewardNotice` in `AppHost` (all games), en+nb `rewards.json`, `e2e/rewards.spec.ts`, CHANGELOG
Tests: lint + typecheck + build green; `npm test` 933/933 vitest + 46/46 scripts; e2e/rewards.spec.ts 1/1 on desktop + mobile (other specs not run locally, per brief)
**FK note for tech-lead:** `user_rewards.user_id REFERENCES users(id) ON DELETE CASCADE` (AC needs the cascade). If 0003's `users` rebuild runs after 0004 anywhere (e.g. 0003 merged second and renumbered), it must preserve `user_rewards` like sessions/app_progress/app_results, or rewards are wiped. 0004 does not depend on 0003's content.
New backlog items: none
Blockers / needs from human: none
Notes: 3 existing exact-shape tests (apps.test, apps-preview.test) gained the new `reward` field; nothing removed. Backfill runs in the migration; rounds saved between migrate and deploy do not count.
Retro note: putting the reward SQL in the existing results batch kept the cap atomic with no app code.

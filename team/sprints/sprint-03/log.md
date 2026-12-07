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
Outcome: done. Review PASS, squash-merged to `main`, ENH-0015 → in-test (merge a001870). Remote branch NOT deleted: push --delete refused by proxy (403).
Tests: lint + typecheck OK; vitest 900/900 (tell-time tests unchanged); branch CI d408b5c green (unit + e2e).
New backlog items: none (Chromium 1243/1255 mismatch is sandbox-only, CI e2e green)
Blockers / needs from human: none
Main CI + staging: a001870 deploy green (CI e2e superseded by ENH-0008 push); 81ec226 CI + staging green.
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

## Handoff — developer — ENH-0035
Outcome: done
Changed: branch `feat/ENH-0035-rewards`: `migrations/0004_user_rewards.sql`, `src/shared/rewards.ts`, `src/worker/db/rewards.ts`, hook in `src/worker/routes/apps.ts` (+ `extra` stmts in `saveResult`), `GET /api/me/rewards` in `me.ts`, `/rewards` page, home link, `RewardNotice` in `AppHost` (all games), en+nb `rewards.json`, `e2e/rewards.spec.ts`, CHANGELOG
Tests: lint + typecheck + build green; `npm test` 933/933 vitest + 46/46 scripts; e2e/rewards.spec.ts 1/1 on desktop + mobile (other specs not run locally, per brief)
**FK note for tech-lead:** `user_rewards.user_id REFERENCES users(id) ON DELETE CASCADE` (AC needs the cascade). If 0003's `users` rebuild runs after 0004 anywhere (e.g. 0003 merged second and renumbered), it must preserve `user_rewards` like sessions/app_progress/app_results, or rewards are wiped. 0004 does not depend on 0003's content.
New backlog items: none
Blockers / needs from human: none
Notes: 3 existing exact-shape tests (apps.test, apps-preview.test) gained the new `reward` field; nothing removed. Backfill runs in the migration; rounds saved between migrate and deploy do not count.
Retro note: putting the reward SQL in the existing results batch kept the cap atomic with no app code.

## Handoff — tech-lead — ENH-0035 review
Outcome: done. Review PASS, rebased on main (CHANGELOG + log kept both sides), squash-merged as `ENH-0035: Reward track ...`; ENH-0035 → in-test. Remote branch `feat/ENH-0035-rewards` left (proxy blocks deletion).
Tests: lint + typecheck OK; vitest 980/980 + scripts 46/46; ad-hoc 6 concurrent saves → exactly 400 reward XP; e2e local (rewards, a11y, layout, apps, home; desktop/mobile/tablet) 86/86. Added /rewards to layout.spec (320 px, 200% text) and a11y.spec (axe).
Review: reward upsert is in the round's D1 batch from server xpAwarded only; cap is SQL-atomic per Oslo day; backfill min(total,1000) runs once (migration tracking); no buy/trade path; en/nb parity.
Migration order decision: 0004 (ENH-0035) ships first; ENH-0036 renumbers to 0005_language_fr.sql and backs up/restores user_rewards in the users rebuild, row-count test extended (note on ENH-0036).
New backlog items: none. Blockers: none.
Retro note: hooking rewards into the existing results batch made the cap atomic without app code.

## Handoff — developer — BUG-0014
Outcome: done (in-review)
Changed: branch `fix/BUG-0014-e2e-seed`: e2e/helpers/local-d1.ts (cross-worker mkdir lock around every wrangler write; `retryOnServerError` 500/503), new e2e/helpers/seed.ts (`seedLearner`/`deleteLearner`/`signInAsAdmin`/`SEEDED_TIMEOUT_MS`, takes `appId`, for math ENH-0015), e2e/tell-time.spec.ts (5 seeded describes: timeout 120 s, use the shared helper), e2e/helpers/local-d1.test.ts (+6 unit tests)
Tests: lint + typecheck green. Local tell-time x 3 projects, 2 runs: every seeded test first-try green except ENH-0012 (axe color-contrast, sandbox-only: same failure on main's e2e code with the sandbox's older Chromium 1243). Branch CI full run 47801054705: 362 passed, 0 flaky, 0 failed; CI 47802609413: 362 passed, 0 flaky (2 full runs in a row).
New backlog items: none (proposed: task "sandbox Chromium 1243 vs Playwright 1.65.1 (1255): axe color-contrast fails ENH-0012 locally")
Blockers / needs from human: none. Main-CI "3 runs without SQLITE_BUSY" AC can only be checked after merge.
Retro note: sandbox browsers do not match Playwright 1.65.1; PLAYWRIGHT_BROWSERS_PATH pointing at a symlinked 1255 -> 1243 copy in the scratchpad works without installing.

## Handoff — qa-engineer — ENH-0015, ENH-0008
Outcome: done. Both items PASS → `done`. Verdict **GO**. Report: `team/test-reports/2026-12-07-sprint-03-math-admin.md`. Branch `chore/sprint-03-qa-1`.
Changed: test report, backlog (ENH-0015/ENH-0008 notes + done, BUG-0017 note, new BUG-0018, ENH-0042), this log.
Tests: staging deploy + smoke 11/11 with `/api/health` = `a351bf1` (CI 47805375954); local CI=1 a351bf1: math/admin-users/home-new/apps e2e 98/98 on 3 projects; QA probe 6/6 (levels 1-5, forged results, fast taps, nb 375 px 200% keyboard + axe, last admin, cascade, PIN reset clears the lock, rename rules).
Not verified on staging: signed-in flows. The sandbox proxy refuses the staging host (403) and has no `E2E_*` credentials (TASK-0028).
New backlog items: BUG-0018 (S4 Otto "make ten" line on counting questions), ENH-0042 (v2 check questions vs. level)
Blockers / needs from human: none
Retro note: staging is unreachable from this sandbox. Signed-in staging checks need TASK-0028 plus an allowed host, or they stay CI/local-only.

## Handoff — tech-lead — BUG-0014 review
Outcome: done. Review PASS after a tech-lead review fix (997ce2c on `fix/BUG-0014-e2e-seed-r2`): the stale takeover could let two workers write (a live owner was taken over after 120 s, but one locked call can run 5 wrangler tries; two waiters that both saw a stale lock could both replace it). Now: a live owner is never taken over, takeover happens under a guard dir with a re-check, PID reuse is caught through held tokens, and the `local-d1` setup project clears a crashed run's lock. Squash-merged to `main` as 441a737; BUG-0014 → in-test. CHANGELOG line added.
Tests: lint + typecheck OK; vitest 980/980; lock/retry helper tests 14/14; branch CI 47804867595 (r2): 399 passed, 0 flaky, 0 failed.
QA: AC 4 "3 main CI runs without SQLITE_BUSY flake" still to check. `seed.ts` is generic (`appId`) and reusable by math.
New backlog items: TASK-0047 (rewards.spec should use seedLearner). QA branch `chore/sprint-03-qa-1` merged to main (log kept both sides). Remote branches `fix/BUG-0014-e2e-seed(-r2)` and `chore/sprint-03-qa-1` NOT deleted (the proxy blocks it).
Blockers / needs from human: none
Retro note: mkdir locks need a guarded, re-checked takeover; "stale by age" is unsafe when the holder can run longer than the limit.
ENH-0035 main CI + staging: 9bf975e staging deploy green, migration 0004_user_rewards applied on staging (CI run cancelled by the next push); 8e9796c (includes 9bf975e) CI + staging green.

## Handoff — developer — ENH-0018
Outcome: done (in-review)
Changed: branch `feat/ENH-0018-admin-progress`: read-only `GET /api/admin/progress` -> `{users:[{userId, apps:[{appId, level, xp, lastPlayedAt}]}]}` (routes/admin.ts, new db/adminProgress.ts, one LEFT JOIN query, no `data`); "Progress" toggle (aria-expanded) in `.user-card__actions` + new UserProgress.tsx (translated game name, level, XP, date + today/yesterday/N days ago, "Has not played yet"); en/nb; CHANGELOG. No migration.
Tests: lint, typecheck, build green; after rebase on 8e9796c: `npm test` 992 vitest + 46 script pass (new: admin-progress.test.ts 4 integration, UserProgress.test.tsx 8 component); e2e admin-progress.spec + admin-users.spec desktop/mobile (+setup projects) 67/67 pass.
New backlog items: none
Blockers / needs from human: none. Merge note: ENH-0036 must add `fr` for the new `admin.users.progress*` / `admin.progress.*` keys. Add `/api/admin/progress` to TASK-0035 authz matrix when it lands.
Retro note: Intl.RelativeTimeFormat says "døgn" in nb, so relative days are our own plural keys.

## Handoff — tech-lead — ENH-0018 review
Outcome: done. Review PASS: `GET /api/admin/progress` behind `admin.use('*', requireAdmin())` (401/403 integration-tested), response is ids/appId/level/xp/updated_at only (no `data`, PIN or hash; tested), one LEFT JOIN on PK (user_id, app_id), fine for family-size lists; UI toggle has aria-expanded/aria-controls, 320 px wrapping CSS, en/nb parity. Squash-merged to `main` as 8f04e95 (sprint log conflict: kept both sides); ENH-0018 → in-test.
Tests: lint + typecheck OK; vitest admin-progress + admin components 12/12; branch CI 47850642755 green (unit + E2E).
New backlog items: none. TASK-0035 note added (`/api/admin/progress` in authz matrix). ENH-0036 must add `fr` for the new admin progress keys. Remote branch not deleted (proxy blocks it).
Blockers / needs from human: none
Retro note: a rebased branch with green CI made review quick; sprint-log appends keep conflicting on merge.
ENH-0018 main CI + staging: 8f04e95 staging deploy green (CI cancelled by next push); 3b13b86 (includes 8f04e95) CI 47852912328 + staging 47852912455 green.

## Handoff — qa-engineer — ENH-0035, BUG-0014
Outcome: done. ENH-0035 PASS → `done`; BUG-0014 PASS → `done` (caveat below). ENH-0018 not merged (still `ready`), not tested. Verdict **GO** for production (policy B: 0 open S1/S2). Report: `team/test-reports/2026-12-07-sprint-03-rewards.md`. Branch `chore/sprint-03-qa-2`.
Changed: test report, backlog (ENH-0035/BUG-0014 notes + done, BUG-0005 note, new BUG-0019, BUG-0020, ENH-0043), this log.
Tests: local CI=1 0ee044c item e2e 141/141 (3 projects, 0 flaky); QA probe 3/3 (8 concurrent saves → exactly 400 reward XP, day rollover, both games, thresholds 1-10, client fields ignored, 401, cascade, nb 320 px 200% + axe + keyboard, reduced motion); backfill SQL on sample data (min(sum,1000), 0 XP no row, once); staging 0004 applied once (47849085762), smoke 11/11 (47849542668).
Migration 0004: safe for production (additive, one INSERT…SELECT backfill, tracked once). ENH-0036 (0005) must keep user_rewards in its users rebuild.
BUG-0014 AC4: main CI 47849542629 clean (405), 47851349232 cancelled after 397 with 0 retries, 47852912328 413 + 1 flaky from axe colour contrast (BUG-0020), 0 SQLITE_BUSY in all 3. Strictly 2 complete runs + 1 partial.
New backlog items: BUG-0019 (S4 /rewards mid-word breaks 320 px 200%), BUG-0020 (S3 e2e ENH-0012 axe contrast flake in CI), ENH-0043 (v3 clearer "reward XP full" wording for kids)
Blockers / needs from human: none
Retro note: pushes to main keep cancelling main CI (concurrency), so "N consecutive main runs" ACs are slow to collect. Count partial runs or don't cancel the e2e job.

## Handoff — developer — ENH-0036
Outcome: done (in-review), branch `feat/ENH-0036-french`
Changed: migrations/0003_language_fr.sql (+ src/worker/db/migration-0003.test.ts, MIGRATION_TEST_DB binding in vitest.config.ts); src/shared/i18n/locales.ts (fr, OFFERED_LOCALES, pickerLocales, appCatalogLocales); src/client/i18n/fr/*.json; switcher + settings picker; app catalog type/check (src/apps/types.ts, check.ts: fr optional per app until offered); e2e/i18n.spec.ts, e2e/language.spec.ts; CHANGELOG; runbook note
Tests: lint, typecheck, build green; npm test 905/905 + scripts 46/46; e2e i18n+language desktop 35/35. Migration test fails as expected on a naive rebuild (sessions/progress/results lost); wrangler local run on seeded data: same counts
Hidden flag: French not in OFFERED_LOCALES; ENH-0041 adds it, and the catalog test then demands fr in every app (tell-time, math). Admin form already offers Français (lists all LOCALES) = QA path on staging
French strings for TASK-0046: src/client/i18n/fr/*.json (114 strings, en/ alongside). Tell-time game text and result screen stay English in fr until ENH-0041
New backlog items: none
Blockers / needs from human: none. Before merge: devops/QA compare row counts on staging after 0003 (no Cloudflare access here); note a Time Travel restore point before production
Retro note: the row-count test passed on a wrong drop order too (backups save it); sabotaging with the naive rebuild proved the test really detects the cascade

## Handoff — tech-lead — ENH-0036 review
Outcome: done. Review PASS, APPROVED, not merged (awaiting staging pre-migration row counts); ENH-0036 stays in-review
Changed: branch `feat/ENH-0036-french` rebased on main (after ENH-0015; CHANGELOG + log conflicts only); admin New user form lists OFFERED_LOCALES only (+ AdminPage test); ADR-0005 (table rebuild pattern); runbook counts include admin_setup_codes
Migration 0003: correct (children backed up and dropped before users); naive-rebuild sabotage fails 4 tests, so the test catches it
Tests: lint, typecheck, build OK; vitest 936/936, scripts 46/46; e2e desktop+mobile language/i18n/admin 83/83, post-rebase desktop incl. math 50/50
New backlog items: none (ENH-0041 note: it turns fr on and must ship math fr.json too; devops staging/production steps noted on ENH-0036)
Blockers / needs from human: none. Force-push of the rebased branch was refused by the permission system; the rebased branch exists locally only
Retro note: sabotaging the migration with the naive rebuild was the fastest proof that the data-loss test is real

## Handoff — developer — ENH-0036 (r2: migration 0005, user_rewards)
Outcome: done (in-review), branch `feat/ENH-0036-french-r2` (from 411843d, rebased on main through ENH-0018 3b13b86; code head 14e3fbf)
Changed: `migrations/0005_language_fr.sql` (renamed from 0003; user_rewards backed up, dropped first, recreated with 0004 DDL, copied back); `src/worker/db/migration-0005.test.ts` (runs 0001+0002+0004, seeds all 8 tables incl. user_rewards, guard: every table referencing users must be a known child); fr texts for admin edit/delete/unlock, CANNOT_DELETE_SELF, LAST_ADMIN, rewards (new `fr/rewards.json`), admin progress; EditUserDialog lists offered languages + the user's current one (was all LOCALES = Français visible); runbook, ADR-0005, CHANGELOG say 0005
Tests: lint, typecheck, build OK; vitest 1031/1031, scripts 46/46; e2e i18n+language+admin-users+admin-progress+rewards desktop+mobile 117/117. Sabotage: old 0003 body loses user_rewards (2 fail), naive rebuild loses 4 child tables (5 fail). Local wrangler rehearsal 0001/0002/0004/seed/0005: same counts, FK check empty
New backlog items: none
Blockers / needs from human: none. Devops: the 10:48 COUNTS command fails on D1 ("too many terms in compound SELECT"); use scalar subqueries (note on ENH-0036)
Retro note: asserting "children list == every table with an FK to users" turns the next new child table into a failing test instead of silent data loss

## Handoff — tech-lead — ENH-0036 r2 review
Outcome: done. Review PASS, APPROVED, NOT merged (hold until the sprint-03 production tag); ENH-0036 stays in-review
Changed: branch `feat/ENH-0036-french-r2` (+ ADR-0005: no staging row-count rehearsal, Time Travel + migration tests are the safety, per SM decision)
Review: 0005 DDL identical to 0002/0004 incl. user_rewards; children dropped before users; migration-0005.test covers all 8 tables + "every users child is known" guard; edit dialog lists OFFERED + user's current language; fr parity green
Tests: lint, typecheck OK; vitest 1031/1031 + scripts; sabotage (0005 without user_rewards handling) fails 2 tests; e2e desktop language/admin-users/i18n/rewards/admin-progress 69/69
New backlog items: none
Blockers / needs from human: none. SM to signal merge after the production tag
Retro note: the "children == every table with FK to users" guard makes the next new child table a red test, not silent data loss
## Handoff — qa-engineer — ENH-0018, RC v0.8.0
Outcome: done. ENH-0018 PASS → `done` (all 5 AC). RC verdict **GO** for production v0.8.0 at main **`fd6d85d`** (policy B: 0 open S1/S2). Report: `team/test-reports/2026-12-07-sprint-03-rc.md`. Branch `chore/sprint-03-qa-3`.
Changed: test report, backlog notes (ENH-0018 done, BUG-0020 root cause, TASK-0048 sandbox flakes), this log.
Tests: main CI 47854884008 (`fd6d85d`) green, e2e 414/0 flaky; staging deploy + smoke 47854884528 11/11. Local CI=1 RC full e2e (3 projects): 406 passed, 5 failed + 1 flaky = BUG-0020 (tell-time axe contrast during level-up animation, not a product defect), 2 sandbox-only flakes (layout.spec:139, session-ended.spec:16) passed on retry. ENH-0018 QA probe 6/6 (401/403, strict keys, no-store, nb 320 px 200%, keyboard, axe).
New backlog items: none
Blockers / needs from human: production deploy needs the human's "go" (first production release rule).
Retro note: printing axe node targets turned the BUG-0020 "flake" into a known cause in one run. Add it to e2e/helpers/a11y.ts permanently.

## Handoff — devops-engineer — release v0.8.0
Outcome: blocked. v0.8.0 NOT released; production unchanged (still v0.7.0 `1e2a391`). Target was `fd6d85d` (CI 47854884008 green, Deploy staging 47854884528 success, contains migration 0004 and no 0005; the release guard accepts it, so main HEAD `1a4a412` would not be needed).
Changed: this log only (branch `chore/release-v0.8.0`). No tag, no deploy, no CHANGELOG/runbook release row (nothing was released).
Tests: none run (no deploy). Attempt at 2026-12-07T15:42:58Z: `git push origin v0.8.0` → HTTP 403 from the sandbox git proxy; `gh api .../git/tags` and `.../git/refs` → 403 "Write access to this GitHub API path is not permitted through this proxy". Without a tag, `workflow_dispatch` cannot pass the guard, so it was not tried.
New backlog items: none
Blockers / needs from human: someone with push rights pushes the tag: `git tag -a v0.8.0 -m v0.8.0 fd6d85d && git push origin v0.8.0` (or GitHub UI → Releases → new tag v0.8.0 on fd6d85d). Note the UTC time first for D1 Time Travel. Then a DevOps follow-up records the run, CHANGELOG [0.8.0] and the runbook history row.
Retro note: the agent sandbox cannot create tags; agree before the release who pushes the tag.

## Handover — scrum-master — 2026-12-07 (cloud session ends; moving to the stakeholder's PC)
- **Release v0.8.0: stakeholder said "go". Not deployed yet**: the cloud proxy refuses tag pushes (HTTP 403). Next step on the PC:
  - `git tag -a v0.8.0 -m v0.8.0 fd6d85d && git push origin v0.8.0`. This starts `deploy-production.yml`. fd6d85d = CI 47854884008 green, QA GO (`team/test-reports/2026-12-07-sprint-03-rc.md`), contains migration 0004, no French.
  - Note the UTC time just before the push (D1 Time Travel). Then devops: check deploy + smoke + `/api/health`, CHANGELOG `[0.8.0]`, runbook row.
- **Sprint 03 status:**
  - done: ENH-0015, ENH-0008, ENH-0018, ENH-0035, BUG-0014.
  - ENH-0036 (French platform, migration 0005): approved, branch `feat/ENH-0036-french-r3`. Merge right AFTER v0.8.0 is tagged.
  - ENH-0041 (tell-time + math in French): developer branch `feat/ENH-0041-french-games` (WIP, see the ENH-0041 note). Stakeholder decision: French goes LIVE without a gate. The contact checks it on production (TASK-0046, using `team/sprints/sprint-03/french-check.md`).
  - The stakeholder's message is a go for releasing French as v0.9.0 once QA says GO.
- **Then:** QA ENH-0036 + ENH-0041 → release v0.9.0 → tell the stakeholder "French is live" (they asked) → sprint review/retro → sprint 4 planning (ENH-0006 + ENH-0009 account requests first).
- **New small items:** BUG-0019 (S4), BUG-0020 (S3 test timing), ENH-0042, ENH-0043, TASK-0047, TASK-0048.
- **Stray remote branches to delete** (the cloud could not): feat/ENH-0008-admin-edit, feat/ENH-0015-math, feat/ENH-0018-admin-progress, feat/ENH-0035-rewards, feat/ENH-0036-french (+ -r2 once r3 merges), fix/BUG-0014-e2e-seed(-r2), chore/sprint-03-qa-1/2/3, chore/release-v0.8.0, plus the sprint-02 ones.
- Retro notes for this sprint: the cloud cannot tag or delete branches; concurrent pushes cancel main CI runs; the 5-hour rate limit stopped 3 agents mid-task (resuming them worked).

## SM note — 2026-12-07 (cloud session continues)
Stakeholder: "keep building; I'll do the release later." v0.8.0 tag stays on **fd6d85d** even though main moves on (French will merge now). Pulled into the sprint (unplanned, test/CI only): BUG-0020, TASK-0047, plus stretch TASK-0045.

## Handoff — tech-lead — ENH-0036 (merge)
Outcome: done (merged; in-test)
Changed: main squash 32c44fa "ENH-0036: French platform language (migration 0005_language_fr.sql)" from feat/ENH-0036-french-r3 a6bbf8f
Tests: lint, typecheck OK; vitest 1031/1031 (migration-0005 16/16); scripts 46/46
New backlog items: none
Blockers / needs from human: none
Retro note: squash-merge onto main avoided replaying 3 conflicting log/backlog commits.

## Handoff — devops-engineer — TASK-0045
Outcome: done (in-review; staging proof pending merge)
Changed: `.github/workflows/_deploy.yml` (smoke job in `mcr.microsoft.com/playwright:v1.65.1-noble`, timeout 15, no apt/browser install; deploy job outputs `version` for EXPECTED_VERSION), `scripts/playwright-image.test.mjs` (drift check, runs in `npm test`), `docs/runbook.md` (re-run smoke alone), TASK-0045. Branch `chore/TASK-0045-smoke-image`.
Tests: `npm run test:scripts` 47/47; drift test verified to fail with a mismatched tag; prettier/eslint clean. Smoke job runs only after a deploy: proof is the merge's Deploy staging run; production smoke evidence comes with the next release.
New backlog items: none
Blockers / needs from human: none
Retro note: putting the image tag next to a unit test makes dependabot Playwright bumps fail loudly instead of drifting.

## Handoff — tech-lead — TASK-0045 (merge)
Outcome: done (merged; in-test; staging smoke run pending at time of writing)
Changed: main squash 152ae91 "TASK-0045: Run smoke job in pinned Playwright image (no apt), drift test in npm test" from chore/TASK-0045-smoke-image 3576580
Tests: lint OK; vitest 1031/1031; scripts 47/47 (incl. playwright-image drift test)
New backlog items: none
Blockers / needs from human: none
Retro note: deploy-job `version` output removes the need for git in the smoke container.

## Handoff — developer — ENH-0041 (WIP, session ending)
Outcome: partial (code complete; last e2e batch interrupted)
Changed: feat/ENH-0041-french-games (from feat/ENH-0036-french-r3): wordingFr + FR_RULES table (wording.ts), fr explain categories, tell-time/math/demo fr.json, 'fr' in OFFERED_LOCALES unconditionally (stakeholder 2026-12-07: French live on production, TASK-0046 checked there; env gate built then removed), tell-time explanation CSS wrap fix (320 px/200% overflow in fr), team/sprints/sprint-03/french-check.md (4 questions, 27 clock times, all 300 fr strings), e2e/french.spec.ts, fr in layout.spec + 375 px fit list
Tests: lint, typecheck, build OK; vitest 1080/1080, scripts 46/46; e2e french+i18n+language+layout+math+admin-users 135/137 then the 2 fixed (admin radio count 4->5); last re-run (admin-users, tell-time, home, mascot, session-ended, admin-progress) not finished
New backlog items: none (fr rewards.json uses plain spaces before !/: unlike other fr files: tiny follow-up)
Blockers / needs from human: none. SM: record the "French live before TASK-0046" decision on ENH-0036/TASK-0046 (release_with still says otherwise)
Retro note: the e2e FR_OFFERED branches made flipping French on a small, test-guided change

## Handoff — tech-lead — ENH-0041 (review + merge)
Outcome: done (merged; in-test)
Changed: main squash efefe43 "ENH-0041: Tell the time and Math in French; French offered everywhere" (from feat/ENH-0041-french-games 1f66c7f, rebased as feat/ENH-0041-french-games-r3). Review fixes: fr NBSP convention in rewards/admin, .tt-practise wraps at 320 px/200%.
Tests: lint, typecheck OK; vitest 1080/1080; scripts 46/46; branch CI 47866970818 green incl. e2e
New backlog items: none
Blockers / needs from human: none
Retro note: CI fonts (DejaVu) are wider than local Inter; FONTCONFIG_FILE mapping system-ui to DejaVu Sans reproduces CI layout failures locally.

## Handoff — developer — BUG-0020, TASK-0047
Outcome: done (both in-review; test-only, no src/** changes)
Changed: fix/BUG-0020-axe-fade e3f073a: e2e/helpers/a11y.ts (new waitForAnimationsToFinish), e2e/tell-time.spec.ts (ENH-0012 perfect round waits for the 600 ms level-up pop before axe; contrast rule untouched).
  chore/TASK-0047-rewards-seed: e2e/rewards.spec.ts uses seedLearner/deleteLearner + SEEDED_TIMEOUT_MS; e2e/helpers/seed.ts gains optional `rewardXp` (user_rewards row in the same wrangler call).
Tests: BUG-0020 red first (wait removed: desktop en colour-contrast (2) failed 3/3), then perfect-round en+nb x desktop/mobile/tablet x3 = 18/18, after rebase on 933780f 6/6 (retries 0).
  TASK-0047: rewards.spec 9/9 (3 projects x3, retries 0); tell-time desktop 31/31 (excluding the perfect round, fixed on the BUG-0020 branch). lint + typecheck green on both.
New backlog items: none
Blockers / needs from human: none. Branches are independent; TASK-0047 alone still shows the BUG-0020 failure until that branch merges.
Retro note: the QA note with the exact failing nodes made BUG-0020 a 1-line fix plus a helper; reproducing red before green proved the cause.

## Handoff — tech-lead — BUG-0020, TASK-0047 (review + merge)
Outcome: done (both merged; in-test)
Changed: main squash 02b0894 "BUG-0020: ..." (fix/BUG-0020-axe-fade rebased), a8dcd18 "TASK-0047: ..." (chore/TASK-0047-rewards-seed rebased on 02b0894; sprint-log append conflict with ENH-0041 resolved keeping both).
Tests: lint, typecheck OK; vitest 1080/1080; scripts 47/47; local e2e (Chromium 1243 via symlinked PLAYWRIGHT_BROWSERS_PATH) perfect-round x3 projects x2 green, rewards+tell-time x3 projects 60/60.
New backlog items: none
Blockers / needs from human: none
Retro note: CI-mode local e2e needs a prior build (.wrangler/deploy/config.json); dev mode on a private E2E_PORT avoids clashing with parallel agents.

## Handoff — developer — ENH-0038, BUG-0018
Outcome: done (in-review)
Changed: feat/ENH-0038-math-tables — src/apps/math/** (levels 6-8: tables 2/5/10, all tables, division; repeated-addition explanation; server validation), e2e/math.spec.ts, CHANGELOG, french-check.md (9 new fr rows)
Tests: lint, typecheck, build OK; vitest 1099/1099 (math 47); scripts 47/47; e2e math+french x3 projects 45/45
New backlog items: none
Blockers / needs from human: none (French check has 9 new lines for the French reader)
Retro note: no data-version bump needed (levels live in progress.level, old code clamps), so rollback stays safe.

## Handoff — tech-lead — ENH-0038, BUG-0018 (review + merge)
Outcome: done (merged b1e0525; both in-test)
Changed: main squash b1e0525 "ENH-0038: ..." (BUG-0018 in body); docs/runbook.md Roll back: one line on math levels 6-8 -> 5.
Tests: lint OK; vitest 1099/1099; local e2e not run (relying on CI).
New backlog items: none
Blockers / needs from human: none
Retro note: no data-version bump was right; the rollback cost (level drop to 5) is now one runbook line.

## Handoff — qa-engineer — ENH-0036, ENH-0041, TASK-0045, BUG-0020, TASK-0047, RC v0.9.0
Outcome: done. All 5 PASS → `done` (TASK-0045: production smoke AC stays open until the v0.9.0 release run). RC verdict **GO** for production v0.9.0 at main **`3c370a4`** (policy B: 0 open S1/S2). Do NOT tag main HEAD `1d442ec` (ENH-0038/BUG-0018 not QA'd). Report: `team/test-reports/2026-12-07-sprint-03-french-rc.md`. Branch `chore/sprint-03-qa-4`.
Changed: test report, backlog (5 items done + notes, new TASK-0049), this log.
Tests: main CI 47871269585 green, e2e 450/0 flaky; staging deploy+smoke 47871269603 11/11 in Playwright image; staging applied 0005 once (47863030416). Local CI=1 RC full e2e 3 projects: 449 passed, 0 failed, 1 flaky (layout.spec:144, sandbox-only TASK-0048), 9 skipped. Migration rehearsal (real play data, 2 live sessions): 8 tables identical, FK check empty, kids still signed in. French probe 8/8: 40 wrong-answer screens L2-5 match QA's own French table; Français in switcher/settings/admin; fr-FR browser + cookie; en/nb unchanged; fr 320 px/200% on home, games, results, rewards, settings, admin.
New backlog items: TASK-0049 (smoke: sign-in page in fr)
Blockers / needs from human: production tag push (proxy blocks tags); note the UTC time first (0004 + 0005 run on production).
Retro note: dumping every table to sorted JSON before/after and reusing saved session cookies made the migration proof concrete in minutes.

## SM note — 2026-12-07 21:xx UTC: release target changed to v0.9.0
- QA GO for **v0.9.0 at 3c370a4** (3c370a4a457d03b40c9f24bc27606b62d03735e9): everything since v0.7.0 incl. French (migrations 0004 + 0005). Report: `team/test-reports/2026-12-07-sprint-03-french-rc.md`.
- This supersedes the v0.8.0 plan (fd6d85d is never released on its own). The stakeholder's go covers v0.8.0 content and French.
- Tag on the PC: `git tag -a v0.9.0 -m v0.9.0 3c370a4 && git push origin v0.9.0`. Note the UTC time first (D1 Time Travel). Then devops checks deploy, smoke (link it on TASK-0045), `/api/health` version 3c370a4, CHANGELOG `[0.9.0]` and runbook row.
- Main after 3c370a4 (ENH-0038, ENH-0030) is NOT in this release; it goes in the next one after QA.

## Handoff — tech-lead — ENH-0038, BUG-0018 (revert)
Outcome: blocked (merged b1e0525, then reverted; both back to in-progress)
Changed: main revert of b1e0525 code (team records kept); code is identical to green 3c370a4.
Tests: main CI 47920119105 red: language.spec:371 (fr, 3 projects) and layout.spec:144 (nb, fr; mobile) - home page 327/334 px wide at 320px/200% text from the longer math card description. Staging deployed da9220f (contains ENH-0038) before the revert.
New backlog items: none (fix noted on ENH-0038)
Blockers / needs from human: none
Retro note: a reviewer should run the home-page 320px/200% e2e when i18n descriptions change, not only the app's own spec.

## Handoff — developer — ENH-0030
Outcome: done (in-review)
Changed: feat/ENH-0030-sounds: src/client/audio/* (Web Audio synth + engine + per-kid settings + SoundProvider), src/client/components/sound/* (Music/Sounds toggles, PageTop), App.tsx, Home/AppHost/Rewards/Settings pages, GameMascot + LevelBadge sound hooks (no src/apps/** changes), styles.css (.page-top), i18n en/nb/fr common+settings, e2e/sounds.spec.ts, layout.spec.ts (sound switches), docs/audio-credits.md, CHANGELOG, french-check.md (6 fr strings)
Tests: lint, typecheck, build OK; vitest 1110/1110, scripts 47/47; e2e sounds x3 projects 21/21, layout+a11y+csp x3 60/60 (3 skipped)
New backlog items: none
Blockers / needs from human: none. Manual listen on staging (phone + laptop) still to do.
Retro note: hooking sounds into GameMascot/LevelBadge gave both games sound with zero app code.

## Handoff — tech-lead — ENH-0030 (review + merge)
Outcome: done (merged efaa278; in-test)
Changed: main squash efaa278 "ENH-0030: ..."; rebased twice (ENH-0038 merge, then its revert), kept both sides in CHANGELOG/french-check/log.
Tests: lint OK; vitest 1129/1129; CI full e2e green on rebased branch review/ENH-0030-rebased2 (run 47922865121).
New backlog items: none
Blockers / needs from human: a listening check on a phone and a laptop on staging (volume, loop gap, nothing harsh).
Retro note: the same 5 layout failures on both main and my branch proved they were ENH-0038's, not the new top row.

## Handoff — developer — ENH-0038, BUG-0018 (r2 after revert)
Outcome: done (in-review)
Changed: feat/ENH-0038-math-tables-r2 (rebased on 329b7fb): shorter math card description en/nb/fr, `.app-card__description` wraps, runbook rollback line re-added
Tests: lint, typecheck, build OK; vitest 1129/1129; scripts 47/47; local (CI-like DejaVu fonts) language+layout+math+french x3 projects 113/114 (1 = existing flake on main); branch CI 47928940561 green (e2e 480 passed)
New backlog items: none (proposed: flaky layout.spec:156 desktop, Settings h1 box null, also on main)
Blockers / needs from human: none
Retro note: FONTCONFIG mapping to DejaVu made the local layout checks use CI's fonts.

## Handoff — tech-lead — ENH-0038, BUG-0018 (r2 merge)
Outcome: done (merged; main CI watch follows)
Changed: main (squash of feat/ENH-0038-math-tables-r2 f47c866); delta reviewed vs approved r1: short math description en/nb/fr, wrapping card descriptions, runbook rollback line
Tests: branch CI 47928940561 green (unit 1129, e2e 480)
New backlog items: TASK-0050 (flaky layout.spec.ts:156)
Blockers / needs from human: none
Retro note: reviewing only the delta after a revert kept re-land cheap.

## Handoff — qa-engineer — ENH-0030, ENH-0038, BUG-0018, RC v0.10.0
Outcome: done. All 3 PASS → `done`. RC verdict **GO** for production v0.10.0 at main **`234e284`** (234e2845b4711bccb93ab03b0a96115f3fa42220; policy B: 0 open S1/S2). Report: `team/test-reports/2026-12-08-sprint-03-sounds-tables-rc.md`. Branch `chore/sprint-03-qa-5`.
Changed: test report, backlog (3 items done + notes, new BUG-0021), this log.
Tests: main CI 47931813253 green (unit 1129 + 47, e2e 479 + 1 flaky admin-progress tablet); staging 47931813260 deploy + smoke 11/11. Local CI=1 RC full e2e 3 projects: 478 passed, 0 failed, 2 flaky (layout.spec:156 desktop = TASK-0050), 9 skipped. QA probe 18/18 desktop + 10/10 mobile/tablet: Web Audio spy (0 contexts before first tap; cheer/gentle in both games, level-up 5→6; Sounds off = 0 notes; per-kid; music stops on hidden/sign-out); L6/L7/L8 question kinds + explanations en/nb/fr; 13 forged rounds → 400; XP L7 = L1; slice-1 kid unchanged; BUG-0018 on 40 wrong screens; 320 px/200% en/nb/fr + axe.
New backlog items: BUG-0021 (S4, switch labels break mid-word at 320 px/200% nb/fr)
Blockers / needs from human: tag push v0.10.0 on 234e284 (note UTC time first; 0004 + 0005 run on production if v0.9.0 is not released separately); listen to sounds/music on a phone + laptop; QA cannot judge audio quality.
Retro note: recording each oscillator's frequency + waveform let QA tell cheer, gentle and level-up apart without hearing them.

## SM note — 2026-12-08: release target is now v0.10.0 at 234e284
QA GO (`team/test-reports/2026-12-08-sprint-03-sounds-tables-rc.md`). Supersedes v0.8.0 (fd6d85d) and v0.9.0 (3c370a4). Tag: `v0.10.0` on 234e2845b4711bccb93ab03b0a96115f3fa42220. Runs migrations 0004 + 0005 on production: note the UTC time first. Sprint 03 review and retro written.

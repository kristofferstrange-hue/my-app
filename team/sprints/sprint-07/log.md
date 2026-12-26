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

## Handoff — devops-engineer — TASK-0012
Outcome: done (in review; the last AC, a `workflow_dispatch` run on main after merge, is still to do)
Changed: branch `chore/TASK-0012-uptime`: new .github/workflows/uptime.yml, docs/runbook.md (new "Uptime check" section, monitoring line, stale ENH-0008 "planned"/"not built" lines), CHANGELOG.md, team/backlog/TASK-0012.md
Tests: lint pass; test:scripts 83/83 pass. Both workflow steps were run locally against a mock Cloudflare API and health endpoint on port 4516: up = pass; 503 degraded, non-JSON body, missing secrets, no workers.dev subdomain and connection refused = fail. The URL was masked in every case.
New backlog items: none
Blockers / needs from human: none. The workflow-file write was not blocked. GitHub e-mails the user who last changed the cron line about scheduled runs, so that is whoever's account merges this (the repo owner).
Retro note: Running the step scripts locally against a mock caught that the url command prints the URL itself, so the uptime step had to send that output to a temp dir before masking.

## Handoff — tech-lead — TASK-0012 (review + merge)
Outcome: done (dispatch run result follows in TASK-0012's note)
Changed: main 53df25e (squash of chore/TASK-0012-uptime @ c643cf9); TASK-0012 → in-test. CHANGELOG (Added above Changed) and log conflicts resolved keeping both sides.
Tests: lint pass; test:scripts 83/83. Security review pass: contents: read, SHA-pinned actions, mask before output, body never printed, no github.event.*.
New backlog items: BUG-0045 (S3: deploy logs already print the prod/staging URL unmasked, so uptime masking protects nothing yet)
Blockers / needs from human: none
Main owner: tech-lead until CI and Deploy staging on this push are green.
Retro note: Reviewing the mask in one workflow surfaced the same value leaking unmasked in another; check siblings when reviewing masking.

## Handoff — developer (dev A) — BUG-0044
Outcome: done (in-review)
Changed: branch `fix/BUG-0044-round-key`: migrations/0008_app_results_round_key.sql (+migration-0008.test.ts), src/worker/routes/apps.ts, src/worker/db/progress.ts, AppHost.tsx submitResult (+tests), e2e/save-retry.spec.ts, CHANGELOG
Outside my files: src/worker/db/schema.test.ts (app_results column list gains round_key; needed for green)
Note: api() cannot send headers and api.ts is ENH-0057's, so AppHost has a small postResult() fetch; tech-lead may fold a `headers` option into api() later
Tests: lint, typecheck OK; vitest 1897/1897; test:scripts 83/83; e2e save-retry, back-to-menu, daily-goal, math, home-new, apps, reward-notice, session-ended, csp on 3 projects: 222/222
New backlog items: none
Blockers / needs from human: none. QA: rollback to v0.13.0 on local D1 with 0008 applied
Retro note: A Proxy around env.DB made the constraint-race path deterministic in a unit test.

## Uptime dispatch — TASK-0012
Run 50079896215 on 3315425: success (HTTP 200, status ok). Prod subdomain not in the log (checked via gh api). Main CI 50079842040 + Deploy staging 50079842147 green.

## Handoff — tech-lead — BUG-0044 (review + merge)
Outcome: done (merged ahead of BUG-0043 on Scrum Master's instruction)
Changed: main faaa067 (squash of fix/BUG-0044-round-key @ 0b925e9, migration 0008); BUG-0044 → in-test. Log conflict resolved keeping both sides.
Tests: lint pass; test:scripts 83/83; vitest 1897/1897; build pass. Replay/race/409/no-key/rollback reviewed (see item note).
New backlog items: none (follow-up after ENH-0057: api() takes headers, drop postResult copy; noted in BUG-0044)
Blockers / needs from human: none
Main owner: tech-lead until CI and Deploy staging (applying 0008) on this push are green.
Retro note: A migration test that replays the previous release's exact SQL makes rollback review quick.

## Handoff — developer (dev B) — ENH-0057
Outcome: done (in-review)
Changed: branch `feat/ENH-0057-tell-us`: migration 0009 + test, shared/reports.ts, worker routes reports/admin-reports + db/reports (+tests), REPORT_POLICY, report button/dialog on 5 pages, admin Reports section, report/admin i18n en/nb/fr, e2e/report.spec.ts + report lines in language/layout specs, CHANGELOG, french-check
Tests (after rebase onto BUG-0044, so 0008 + 0009): lint, typecheck OK; vitest 1990/1990; test:scripts 83/83; e2e on desktop, mobile and tablet with CI fonts: report+language+layout+a11y+back-to-menu+mascot+daily-goal+save-retry 294/294, no flaky tests; before rebase, extra page specs (admin, home, rewards, i18n, french, math, ...) 292 passed, 2 skipped
Outside file list (for review): `db/adminUsers.ts` delete also clears `f:<id>` (SQLite reuses ids; failing test first); `HomePage.test.tsx` child order includes `report-bar`
New backlog items: none (proposed: the jsdom vitest project lacks `__APP_VERSION__` define)
Blockers / needs from human: none
Retro note: The fixed-seed 320/200 checks found 4 real layout bugs before review, and e2e also caught the reused-id lock.

## Handoff — tech-lead — ENH-0057
Outcome: done (merged; ENH-0057 → in-test)
Changed: main 1dcc027 (squash of feat/ENH-0057-tell-us @ 017d026, migration 0009). Accepted outside list: adminUsers.ts clears `f:<id>` on delete; HomePage.test child order.
Tests: lint, typecheck pass; vitest 1990/1990; test:scripts 83/83; build pass; e2e report+language+layout+a11y+admin-users+admin-progress+home+home-new+back-to-menu+save-retry, 3 projects, CI fonts 333/333. Rollback: v0.13.0 worker tests on 0008+0009 DB 508/509 (only its schema snapshot sees round_key).
User-id reuse (ids are reused, no AUTOINCREMENT): server side safe. sessions, app_progress, app_results, user_rewards, user_daily_goal, feedback_reports all ON DELETE CASCADE; u:/d:/f: rate keys cleared by deleteUserAsAdmin (the only prod delete path); no other id-keyed stores. Client leak: localStorage sound settings `skillquest.sound.v1.<id>` → BUG-0046 (S4).
New backlog items: BUG-0046 (S4), TASK-0062 (jsdom `__APP_VERSION__`)
Blockers / needs from human: none
Main owner: tech-lead until CI and Deploy staging (applying 0009) on this push are green.
Retro note: The dev's failing-test-first on the reused id made the id-reuse audit quick.

## Handoff — developer (dev A) — TASK-0035
Outcome: done (in-review); needs one rebase after ENH-0057 merges
Changed: branch `chore/TASK-0035-admin-authz-matrix`: new src/worker/routes/admin-authz.test.ts (only), CHANGELOG, backlog
Tests: lint, typecheck OK; vitest 1870/1870 (13 new: 9 routes x 401/403/foreign-Origin/no D1 change, plus self-tests); test:scripts 83/83; no e2e affected (unit test only)
ENH-0057 was not on main at push. After it merges, rebase: /api/admin/reports* join the matrix via app.routes with no code change. If a report route has a param after a segment other than users/requests, it gets a user id (harmless: the guard answers first)
New backlog items: none
Blockers / needs from human: none
Retro note: Building the checker as a function let a leaky test route prove the matrix fails loudly.

## Handoff — tech-lead — TASK-0035
Outcome: done (merged; TASK-0035 → in-test)
Changed: main d655e14 (squash of chore/TASK-0035-admin-authz-matrix @ 33c81ff, rebased on ce633a9; log conflict kept both sides). Tech-lead edit: `/reports/:id` is filled with a stored report (not a user id), and the route floor asserts both report routes.
Tests: lint, typecheck pass; vitest 2005/2005 (authz matrix 15/15, incl. GET /api/admin/reports + DELETE /api/admin/reports/:id); test:scripts 83/83; build pass. Mutation: dropping requireAdmin on admin-reports fails 2 matrix cases with the routes named. Unit test only, no e2e.
New backlog items: none
Blockers / needs from human: none
Main owner: tech-lead until CI and Deploy staging on this push are green.
Retro note: The leaky-route self-test made checking the new routes a 1-minute mutation.

## Handoff — developer — ENH-0024
Outcome: done (in-review)
Changed: branch `feat/ENH-0024-results-rate-limit`: apps.ts (check + count), rate-limit.ts (`RESULT_POLICY` 60/min, lock 1 min, `resultKey` = `p:<userId>`), adminUsers.ts (delete also clears `p:<id>`, as brief asked), new apps-rate-limit.test.ts, new e2e/results-rate-limit.spec.ts, architecture section 2 table row, CHANGELOG
Limit: every round is 10 answers and an answer under 300 ms never counts, so the fastest real play is under 20 rounds/min. 60 gives 3x headroom. Only saved rounds count. BUG-0044 replays are never counted or refused, and 400s do not count. Checked after the replay lookup, before any write (1 read).
AC refined: "Slow down a little" text dropped; the existing "could not save" + Try again covers it (SM brief). Try again with the same key works after Retry-After (unit).
Tests: lint, typecheck, build pass; vitest 2015/2015 (10 new); test:scripts 83/83; e2e save-retry + back-to-menu + daily-goal on 3 projects 123/123; new results-rate-limit spec 3 projects 24/24 (incl. setup projects). Grepped e2e result posters: API loops use fresh kids (levelUpTo <= ~15 rounds), shared learner finishes only a few rounds per project, so nothing nears 60/min.
New backlog items: none
Blockers / needs from human: none
Retro note: Reusing the f:<id> pattern (route check, delete cleanup, tests) made this quick.

## Handoff — tech-lead — ENH-0024
Outcome: done (merged 77f597a, in-test)
Changed: main (squash of feat/ENH-0024-results-rate-limit @ 8a97f6d)
Tests: lint, typecheck, build pass; vitest 2015/2015; test:scripts 83/83; e2e save-retry, results-rate-limit, back-to-menu, daily-goal on 3 projects 126/126
Review: 60/min = over 3x the fastest real play (10 answers x 300 ms min); key is per session user, so no outside lock; each CI shard has its own D1 and the shared learner saves about 3 rounds per project
New backlog items: none
Blockers / needs from human: none
Main owner: tech-lead until CI and Deploy staging on this push are green.
Retro note: Reusing the f:<id> pattern kept the review short.

## Handoff — developer — ENH-0049
Outcome: done (in-review)
Changed: branch `feat/ENH-0049-percent-decimals`; `src/apps/fraction-bakery/**` (levels 6-7: toPercent/fromPercent/toDecimal/fromDecimal in whole hundredths, 100-square bar + chain + slip line, `logic/format.ts` with Intl.NumberFormat, en/nb/fr), `e2e/fraction-bakery.spec.ts`, CHANGELOG, sprint-03 french-check rows
Tests: lint + typecheck green; vitest 1879/1879; test:scripts 83/83; e2e fraction-bakery, layout, language, a11y, back-to-menu, french on 3 projects (CI fonts, CI=1 build, port 4520): 213 passed, 18 skipped (by design), 0 failed, 0 flaky
New backlog items: none
Blockers / needs from human: none. Rollback note in the item: v0.13.0 shows/plays a stored level 6-7 as 5; an open L6/7 round gets 400 once.
Retro note: the 320/200 whole-word check caught nb "sjokoladeplata:" (273 px) before review; fixed-seed cases per string variant paid off.

## Handoff — tech-lead — ENH-0049
Outcome: done (merged d1caccc, in-test)
Changed: main (squash of feat/ENH-0049-percent-decimals @ b2c204c; CHANGELOG, sprint log, french-check kept both sides)
Tests: lint, typecheck, build pass; vitest 2037/2037; test:scripts 83/83; e2e fraction-bakery, layout, language, a11y, back-to-menu, french on 3 projects 222 passed, 18 skipped, 0 failed
Review: whole hundredths only, forged rounds 400; schema 100 but old kinds 12/48; Intl en/nb/fr; rollback note OK
New backlog items: none
Blockers / needs from human: none
Main owner: tech-lead until CI and Deploy staging on this push are green.
Retro note: A background e2e run hit my own 10-minute limit; long e2e runs need the 1-hour limit.

## Handoff — developer — ENH-0058
Outcome: done (in-review)
Changed: branch feat/ENH-0058-measure-lab: new src/apps/measure-lab/**, one line in src/apps/registry.ts (client.ts needs none, it finds apps by convention), new e2e/measure-lab.spec.ts, game-list lines in e2e/back-to-menu.spec.ts (ALL_GAMES) and e2e/mascot.spec.ts (GAMES), CHANGELOG, french-check.md (new section)
Tests: full e2e on 3 projects on base 190c6e6: 937 passed, 0 failed, 74 skipped (30.7 min, CI fonts). Final base c39ead2 (+ENH-0024): lint, typecheck OK; unit 2074/2074 (59 new); test:scripts 83/83; measure-lab + back-to-menu + mascot specs 168 passed, 0 failed
New backlog items: none
Blockers / needs from human: none
Notes: language.spec/layout.spec needed no lines (they check home cards generically), so no overlap with dev B. Staircase draws hm/dam/hg/dag as faint steps so every step is x 10. The e2e matrix adds about 3-4 min of mobile time; devops may want to watch shard length (TL risk note).
Retro note: The 320/200 matrix found two real overflows (long French unit words, big option numbers) before review; picking seeds from the generator keeps the variant list from falling behind the game.

## Handoff — tech-lead — ENH-0058
Outcome: done (merged 8dbba07, in-test)
Changed: main (squash of feat/ENH-0058-measure-lab @ 6b1db26; CHANGELOG, sprint log, french-check kept both sides)
Tests: lint, typecheck, build pass; vitest 2096/2096; test:scripts 83/83; full e2e on 3 projects 937 passed, 77 skipped, 0 failed (44 min locally)
Review: integer-only server, forged rounds 400, Back to menu dialog, Got it pattern, en/nb/fr, rollback harmless (admin shows raw id for old rows)
New backlog items: none (shard times checked after CI)
Blockers / needs from human: none
Main owner: tech-lead until CI and Deploy staging on this push are green.
Retro note: The full e2e takes 44 min locally on a shared machine; run it in the background early.

## Handoff — developer (dev D) — BUG-0043
Outcome: done
Changed: branch fix/BUG-0043-tell-time-wrap: src/apps/tell-time/client/tell-time.css, e2e/tell-time.spec.ts, CHANGELOG.md, team/backlog/BUG-0043.md
Root cause: `.tt-why__hour24` is a `p`, so the global `.hello p` (1.125rem) beat its 7.5vw cap (ENH-0055). Also "Horloge" spilled 2 px in the right clock at 375/200.
Tests: lint, typecheck pass; unit 1857/1857 + scripts 83/83; e2e tell-time + layout + a11y + mascot + language on 3 projects 255/255, 0 flaky (CI mode, CI fonts). New test was red before the fix. Normal-text screenshots at 1280/820/375 pixel-identical before and after.
New backlog items: none
Blockers / needs from human: none
Retro note: The "cap doesn't hold" symptom was the `.hello p` specificity bug again; flipping the live rule in the browser finds these quickly.

## Handoff — tech-lead — BUG-0043
Outcome: done (merged 74a0f24, in-test)
Changed: main (squash of fix/BUG-0043-tell-time-wrap @ 35f33d1 from old base 13bfae4; sprint log kept both sides; CHANGELOG duplicate "### Fixed" heading merged)
Tests: lint, typecheck, build pass; vitest 2096/2096; test:scripts 83/83; e2e tell-time, layout, language on 3 projects 216/216
Note: ENH-0058 CI shards after merge 9.5 / 9.5 / 10.4 min (run 50115567372): under 15, no 4th-shard task
New backlog items: none
Blockers / needs from human: none
Main owner: tech-lead until CI and Deploy staging on this push are green.
Retro note: Squashing an old-base branch was painless because it only touched its own files.

## Handoff — developer (dev D) — ENH-0055
Outcome: done
Changed: branch fix/ENH-0055-hello-p: src/client/styles.css, src/client/components/mascot/mascot.css, src/apps/{tell-time,math,fraction-bakery,pattern-hunt,world-trip}/client/*.css, new e2e/game-p-rules.spec.ts, CHANGELOG.md
Note: `.hello p` hid ~35 game `p` rules, not just Otto's cap. Pinned to what kids see (desktop unchanged); designed-but-never-shown values listed as a decision point in the handoff to the Scrum Master.
Tests: lint, typecheck pass; unit 1990/1990 + scripts 83/83; e2e (5 game specs, back-to-menu, french, report, save-retry, layout, a11y, mascot, language, game-p-rules) 3 projects: 543 pass + 3 fail (world-trip fr 0-star line at 320/200) -> fixed -> rerun 336/336. Screenshots before/after x2 on main ce633a9, 0 noise: only Otto's bubble at normal text. Rebased on 48c117c: unit 2037/2037, e2e (fraction-bakery + shared specs) 255/255. ENH-0049's `p.fb-value--big` now shows at its designed size (was hidden by `.hello p`).
New backlog items: none (proposals in handoff)
Blockers / needs from human: none (one decision point, optional)
Retro note: Flipping the live CSS rule in the page and diffing computed styles found every affected rule in minutes; screenshots then only had to confirm.

## Handoff — tech-lead — ENH-0055
Outcome: done (merged c71d562, in-test)
Changed: main (squash of fix/ENH-0055-hello-p @ 35f42e7; CHANGELOG, sprint log kept both sides). At merge: measure-lab p rules pinned to today's look like the other games, measure-lab added to game-p-rules spec
Tests: lint, typecheck, build pass; vitest 2096/2096; test:scripts 83/83; full e2e on 3 projects 955 passed / 3 failed (measure-lab L5 320/200, before the pin); after the pin, measure-lab, game-p-rules, layout, language, mascot, a11y, back-to-menu on 3 projects 270 passed, 0 failed
Screens: desktop before/after, built twice each: identical except Otto's bubble (intended)
New backlog items: ENH-0060 (Measuring lab sum at its designed size, ready, S)
Blockers / needs from human: none
Main owner: tech-lead until CI and Deploy staging on this push are green.
Retro note: Branches that change shared CSS need a rerun at merge against games that landed after them.

## Handoff — tech-writer — sprint 07 docs pass (ENH-0057, ENH-0058, ENH-0049, ENH-0024, BUG-0043, ENH-0055, BUG-0044, TASK-0012)
Outcome: done
Changed: branch `docs/s07-user-guide`: docs/user-guide.md (new "Tell us about a problem or an idea", new "Play Measuring lab", Fraction bakery levels 6-7, could-not-save lines for ENH-0024 and BUG-0044, games list, privacy line), docs/admin-guide.md (new "Read the kids' reports", admin page parts, delete removes reports), docs/runbook.md ("Other per-user limits" p:/f:, "Tell us reports", 0009 migration and rollback lines), docs/README.md (index), CHANGELOG.md (ENH-0057 and ENH-0055 lines corrected; all 11 merged sprint items present), team/backlog/TASK-0063.md
Tests: docs only (*.md in .prettierignore). Every statement checked against code on c73563c (report/admin i18n, ReportDialog, Reports.tsx, rate-limit.ts, reports.ts, measure-lab and fraction-bakery i18n/generate). No URLs, e-mails or secrets added.
New backlog items: TASK-0063 (runbook rollback lines for 0008/BUG-0044, ENH-0049, ENH-0058; devops)
Blockers / needs from human: none. Not written per "Ship first, docs later": release notes. BUG-0043, ENH-0055 and TASK-0012 need no user-guide change (CHANGELOG covers them; runbook uptime section already done by devops).
Retro note: The item logs carried rollback facts "runbook-style" but nobody moved them into the runbook; a one-line runbook rollback entry per migration or level change at merge would avoid the catch-up task.

## Handoff — devops-engineer — TASK-0063
Outcome: done (in-review)
Changed: branch `docs/TASK-0063-rollback-lines` (on docs/s07-user-guide 1e586ce): docs/runbook.md (Roll back: Fraction bakery levels 6-7 -> 5 (ENH-0049), Measuring lab (ENH-0058), saved once / migration 0008 (BUG-0044); D1 migrations: 0008 bullet), team/backlog/TASK-0063.md
Tests: docs only (*.md in .prettierignore). Facts checked against v0.13.0 (42c27d7): /api/apps lists only known games, /api/apps/measure-lab/* -> 404 APP_NOT_FOUND, admin Progress falls back to the raw app id; migration 0008 header; merger's check v0.13.0 worker tests on 0008+0009 DB 508/509 (schema snapshot only). No URLs, e-mails or secrets added.
New backlog items: none
Blockers / needs from human: none
Retro note: Each item's rollback note in its log made this a quick check against the tagged code.

## Handoff — tech-lead — TASK-0063 (+ sprint 07 docs pass: ENH-0057, ENH-0058, ENH-0049, ENH-0024, BUG-0044)
Outcome: done
Changed: main: squash 5415563 of docs/TASK-0063-rollback-lines (9fd979c, stacked on docs/s07-user-guide 1e586ce); bookkeeping commit on top. TASK-0063 in-test.
Tests: docs only; prettier --check pass; .github/scripts/ci-paths.mjs isIgnored true for all 7 paths, so CI and Deploy staging do not run on this push (expected; c73563c CI and staging green). Statements checked against main c73563c and rollback lines against v0.13.0 (42c27d7). No URLs, e-mails or secrets.
New backlog items: none
Blockers / needs from human: none
Retro note: A stacked docs branch with each fact traceable to a file or item log made review a grep exercise.

## Handoff — developer — ENH-0056
Outcome: done
Changed: branch feat/ENH-0056-focus-try-again (code 7a7bfac on c73563c): new src/client/components/game/TryAgain.tsx (+test, index export); the "Try again" button in the error branch of all 6 src/apps/*/client/App.tsx (+1 App test each: 1st and 2nd failure); e2e/back-to-menu.spec.ts (+1 test); CHANGELOG.md
Note: focus on mount; every failure remounts the error branch (error -> saving -> error), so focus returns each time. role=alert, Back to menu + confirm, CSS unchanged. Pure mouse/touch: focus but no ring (Chromium :focus-visible); keyboard: ring.
Tests: lint, typecheck, build pass; vitest 2104/2104 (+8; the 6 new App tests fail on main); test:scripts 83/83; e2e back-to-menu + a11y + save-retry on 3 projects 117 passed (32 per device project), 0 failed, 0 flaky
New backlog items: none
Blockers / needs from human: none
Retro note: The mixed mouse-after-keyboard case looked like a ring for mouse users until a 20-line browser probe showed it was Chromium keeping keyboard modality on an already focused button.

## Handoff — tech-lead — ENH-0056
Outcome: done (review pass, merged, in-test)
Changed: main: squash 231cf7a of feat/ENH-0056-focus-try-again (1f6d547, code 7a7bfac) on 1329de0; sprint-log conflict kept both entries; bookkeeping 5331fb9 + this entry. ENH-0056 in-test.
Review: TryAgainButton only renders in the error branch (never the initial phase), so no focus moves on first render or in play; each retry goes error -> saving -> error, so it remounts and refocuses. role=alert unchanged (1 alert per failure, e2e checks). Back to menu confirm unchanged: the modal dialog makes the page inert, so a late focus() cannot steal from it. No CSS changes.
Tests (merge result 231cf7a): lint, typecheck, build pass; vitest 2104/2104; test:scripts 83/83; full e2e desktop/mobile/tablet (CI fonts, trace off) 964 passed, 74 skipped, 0 failed, 0 flaky (incl. large-text).
CI: 50143992659 success (shards 9m47s / 10m39s / 10m08s, all under 15 min, no task filed). Deploy staging: 50143992615 success (deploy + smoke).
New backlog items: none
Blockers / needs from human: none
Retro note: The scratchpad holds hundreds of old logs and worktrees from earlier sprints; a sprint-end cleanup would save shared disk.

## Handoff — qa-engineer — RC v0.14.0 (ENH-0057, ENH-0058, ENH-0049, ENH-0024, ENH-0056, ENH-0055, BUG-0044, BUG-0043, TASK-0012, TASK-0026, TASK-0035, TASK-0054, TASK-0063)
Outcome: done. **Verdict: GO** for v0.14.0 from main `e98b398` (code `231cf7a`). Report: team/test-reports/2026-12-17-sprint-07-rc.md
Changed: branch qa/s07-rc: test report, 13 items in-test -> done with QA notes, 4 new items; this entry. No code changes.
Tests: lint, typecheck, build green; vitest 2104/2104; test:scripts 83/83; backlog CLI 4/4; full e2e desktop/mobile/tablet (CI fonts, trace off) 964 passed, 74 skipped, 0 failed, 0 flaky (27.7 min). CI 50143992659 and Deploy staging 50143992615 green (logs via gh api). QA probes 27 green: 450 Measuring lab and 240 Fraction bakery L6-7 questions checked independently (0 maths mismatches), Tell us at 320/200 en/nb/fr on every signed-in page, could-not-save focus in all 6 games nb/fr, rate-limit and round-key API probes. Rollback v0.13.0 over 0008+0009 and roll forward: matches the runbook.
New backlog items: BUG-0047 (S4), BUG-0048 (S4), TASK-0064, ENH-0061
Blockers / needs from human: none (production deploy needs the human's go as usual)
Retro note: Checking right/wrong from the numbers on screen, not from the game's own generator, is what makes a new maths game trustworthy. It took one probe per game and found 0 mismatches in 690 questions.

## Handoff — devops-engineer — Release v0.14.0 to production (run 51945045403)
Outcome: done. Production runs v0.14.0 (`231cf7a`).
Run: Deploy production [51945045403](https://github.com/kristofferstrange-hue/my-app/actions/runs/51945045403) (tag push v0.14.0, queued 12:04Z, success 12:08Z). Release guard passed: tag on main, evidence commit `231cf7a` itself (no ancestor). Gate lint + unit tests green. D1: `0008_app_results_round_key.sql` and `0009_feedback_reports.sql` applied, both ✅, 12:06:40 UTC (Time Travel restore point 2026-12-26T12:06:38Z). Deployed 12:06:48 UTC, Worker version `31444e77-0152-41a7-bf06-f1b504747819`. `PIN_PEPPER` kept and verified. Live visibility `public`, so no admin setup code or artifact. Reachable after 1 attempt. Smoke 11/11 passed (job 160604937964, playwright v1.65.1-noble container, `EXPECTED_VERSION=231cf7a`).
Uptime: no scheduled Uptime run since the deploy yet (last 51930575645 at 09:50Z, success; GitHub runs the hourly cron irregularly).
Changed: main: CHANGELOG.md ([0.14.0] - 2026-12-26 + empty [Unreleased]), docs/runbook.md (Release history v0.14.0 row), README.md (live v0.14.0, Measuring lab in the game list), team/backlog/BUG-0049.md, this entry. No re-runs, no rollback, admin-access.yml not run.
Tests: none run locally (CI gate and smoke above).
New backlog items: BUG-0049 (S2, ci): the deploy job prints the full workers.dev URL unmasked in the public repo's logs ("Resolve public URL" and the env block of "Wait until reachable").
Blockers / needs from human: none for the release. BUG-0049: decide whether old public run logs that show the URL should be deleted after the fix.
Retro note: Assuming "the logs mask the URL" was wrong. Workers.dev URLs are not secrets, so GitHub only masks them if the workflow calls ::add-mask:: itself.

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

## Handoff — developer — ENH-0006, ENH-0009
Outcome: done (both in-review, ship together)
Changed: branch feat/ENH-0006-account-requests (CI green at 287c962). POST /api/auth/requests; GET/approve/reject /api/admin/requests; /request page + sign-in link; "Requests (N)" on /admin; new error code REQUESTS_FULL (common.json en/nb/fr); CHANGELOG; fr strings in sprint-03/french-check.md "Sprint 04"
Tests: lint, typecheck, build OK; npm test 1160 + 47 scripts pass (19 new route tests, 12 new component tests); e2e full 3 projects with CI fonts: 482 pass, 2 fail = layout.spec:156 kid/settings (known TASK-0050 flake, not touched); language.spec + layout.spec rerun: only the same :156 flake
New backlog items: none (proposed: add /request to e2e/layout.spec.ts after batch D merges; architecture.md API table still lists the planned POST /api/account-requests)
Blockers / needs from human: none
Retro note: e2e for a rate-limited public endpoint is local-only (staging edge overwrites the test client IP); the route tests carry the limits.

## Handoff — tech-lead — ENH-0006, ENH-0009 (review + merge)
Outcome: done. Squash-merged feat/ENH-0006-account-requests (b38dfb4) to main; both in-test
Changed: main (this commit); docs/architecture.md API table now lists the real request routes
Tests: lint, typecheck, npm test 1160 + 47 scripts pass locally; branch CI 47941959343 green (487 e2e pass, language+layout specs on 3 projects)
Security: lock check before PBKDF2 on CF-Connecting-IP key; 20 cap; 30-day purge; same pepper/iterations; no sign-in before approval; CSRF; atomic approve re-checks users. Known limit: parallel burst can exceed 3/hour (bounded by 20 cap)
New backlog items: TASK-0052 (/request in layout.spec); TASK-0035 note (new admin routes)
Blockers / needs from human: none
Retro note: route tests that pin every security rule made this review fast.

## Handoff — developer — BUG-0019, BUG-0021, TASK-0050
Outcome: done
Changed: branch fix/BUG-0019-word-breaks; rewards.css, sound.css, home.css, language.css, e2e/layout.spec.ts, CHANGELOG.md
Fix: overflow-wrap anywhere -> break-word (+ min-width:0/max-width where needed); sound switch wraps state under name; picker option stacks when narrow; app-card description drops hyphens:auto; rewards h1 min size capped at 16vw
Tests: lint, typecheck, unit 1129 + scripts 47 pass, build ok; CI fonts: layout+language x 3 projects 90/90; layout desktop --repeat-each=20 0 failed/0 flaky; new whole-word assertion fails on old CSS (verified)
TASK-0050: wait for Settings h1 by name, boxOf() polls boundingBox; Settings link opened by keyboard (mobile tap sometimes hit an app card, pre-existing)
New backlog items: none (proposed: shared .button/.language-switcher/login in styles.css, mascot.css, admin.css still use anywhere)
Blockers / needs from human: none
Retro note: a probe with a broad selector found the real offenders fast; long words (fr "récompenses") still break where they cannot fit.

## Handoff — tech-lead — BUG-0019, BUG-0021, TASK-0050 (review + merge)
Outcome: done. Squash-merged fix/BUG-0019-word-breaks to main (this commit); all three in-test
Review: break-word over anywhere correct; dropping hyphens:auto accepted (it split words that fit; too-long words still break, no sideways scroll); expectWholeWords sound; TASK-0050 waits are expect/poll, no sleeps
Tests: rebased on 2a18d9c (ENH-0006/0009); lint, npm test 1160 + 47 pass; CI fonts language+layout+account-requests x3 projects 97 pass / 2 skipped
New backlog items: none
Blockers / needs from human: none
Retro note: deferring the hyphens decision to the developer with an e2e that measures it worked.

## Handoff — tech-lead — new games refinement (ENH-0044, ENH-0045, ENH-0046)
Outcome: done
Changed: branch chore/new-games-refinement; ENH-0044 (L), ENH-0045 (M, was L), ENH-0046 (M) ready; docs/games/README.md; docs/adr/0006-world-trip-names-and-flags.md
Tests: none run (refinement only)
New backlog items: ENH-0047 (S, ready), ENH-0048 (M, ready), ENH-0049 (M, ready), ENH-0050 (L, ready), ENH-0051 (L, new), ENH-0052 (L, new)
Order: ENH-0046 (sprint 04 stretch) -> ENH-0045 + ENH-0044 (sprint 05) -> ENH-0047/0048/0049/0050
Blockers / needs from human: none (French strings and checker questions are in each item for TASK-0046)
Retro note: the Math plug-in shell makes a new game mostly content + explanation work.

## Handoff — developer — ENH-0043, ENH-0037
Outcome: done (both in-review, one branch)
Changed: feat/ENH-0043-kind-messages. ENH-0043: reward.capReachedNow (shared + db/rewards.ts), RewardNotice picks full/short/no cap text, rewards.json capFull/capShort en/nb/fr. ENH-0037: lastCounted in TellTimeData + MathData (no version bump), shared TooFastNote in components/game, apps.json result.tooFast en/nb/fr.
Math files touched (E's area, small and separate commit): src/apps/math/server.ts, client/App.tsx, server.test.ts, client/App.test.tsx. ENH-0039 branch edits other hunks of server.ts only. Also e2e/helpers/seed.ts (+rewardTodayXp). No CSS change.
Tests: npm test 1151 + 47 pass; lint, typecheck, build green; e2e rewards/tell-time/math on desktop+mobile 63/63, tablet (+french, i18n) 54/54. A first full run had 1 failure in the new rewards test that did not reproduce in 3 reruns (load timing, watch in CI).
New backlog items: none
Blockers / needs from human: none. New fr strings in sprint-03/french-check.md, section "Sprint 04" (TASK-0046).
Retro note: the tech-lead's precise technical notes (field names, where the decision lives) made this quick.

## Handoff — tech-lead — ENH-0043, ENH-0037 (review + merge)
Outcome: done. Squash-merged feat/ENH-0043-kind-messages to main (this commit); both in-test
Review: capReachedNow server-side; notice full/short/none; lastCounted with no version bump is rollback-safe (old code drops it, reads default to last = no line); shared TooFastNote; seed rewardTodayXp
Fix in review: new rewards e2e ran axe during the level-up pop (BUG-0020 pattern) -> the developer's unexplained failure; added waitForAnimationsToFinish
Tests: lint, npm test 1182 + 47 pass; full e2e x3 projects CI fonts 492 pass / 1 fail (that test) before fix; rewards.spec --repeat-each=5 x3 projects 51/51 after
New backlog items: none
Blockers / needs from human: none
Retro note: an "unexplained" e2e failure on a level-up screen is almost always the pop animation; the helper exists, use it.

## Handoff — developer — ENH-0039
Outcome: done (in-review)
Changed: branch feat/ENH-0039-math-100 — src/apps/math/** (levels 9-11, MAX_LEVEL 11, split explanation, en/nb/fr), e2e/math.spec.ts, CHANGELOG, runbook rollback line, sprint-03 french-check "Sprint 04"
Tests: npm test 1144/1144 unit + scripts green; lint, typecheck, build green; e2e math + layout on all projects with DejaVu fonts 78/78
New backlog items: none
Blockers / needs from human: none
Retro note: random draw + one classifier (bigLevelOf) kept client generator and server check in lockstep.

## Handoff — tech-lead — ENH-0039 (review + merge)
Outcome: done. Squash-merged feat/ENH-0039-math-100 to main (this commit); in-test
Review: bigLevelOf shared by generator, options and server validation; numbers to 1000; distractors never the answer; tens/ones split; long-answer buttons fit 320 px/200%; runbook rollback line; server.test limits OK. Rebased onto ENH-0037: math keeps lastCounted + TooFastNote
Fix in review: e2e splitWhy expected a split for "23 − 10" (no ones), the app rightly answers directly -> random flake; fixed
Tests: lint, typecheck, npm test 1197 + 47 pass; full e2e x3 projects CI fonts 504 pass / 1 flaky (that test) before fix; ENH-0039 math e2e --repeat-each=3 no retries 57/57 after
New backlog items: none
Blockers / needs from human: none
Retro note: e2e helpers that rebuild random-data expectations must mirror the app's edge cases (zero parts).

## Handoff — developer — ENH-0045
Outcome: done (in-review)
Changed: feat/ENH-0045-world-trip. src/apps/world-trip/** (45-country data, look-alikes, 4 levels, explanation + card, server checks codes), icon, registry line, e2e/world-trip.spec.ts, CHANGELOG, fr strings in sprint-03/french-check.md (Sprint 04). main merged in (not rebased: already pushed); TooFastNote/lastCounted adopted.
Tests: lint, typecheck, build green; npm test 1227 + 47 pass; e2e world-trip + language + layout x3 projects, CI fonts: 102/102.
New backlog items: none
Blockers / needs from human: none. nb names to confirm in the next Norwegian check: Helsingfors/Helsinki, Bucuresti/Bukarest (+ Luxembourg/Luxemburg, an Intl allowlist entry).
Retro note: at 200% text, rem paddings in nested boxes eat a 320 px screen; use min(rem, vw) and overflow-wrap:anywhere inside fixed-width boxes.
Update: branch CI green on 4e00543 (lint/unit/build + full e2e). Also touched e2e/home.spec.ts (outside my list): the Tab-to-Sign-out loop now allows one Tab per game card; a 3rd card broke its fixed limit of 10 (Pattern hunt would too).

## Handoff — tech-lead — ENH-0045 (review + merge)
Outcome: done. Squash-merged feat/ENH-0045-world-trip to main (this commit); in-test
Review: data/regions/names match the item table (45 x en/nb/fr), parity OK, Intl allowlist (en BA, nb LU, fr VA) OK; server accepts the 41 capital-question codes by design (city-states never asked or offered; ENH-0050 widens it), rejects unknown codes, duplicates, wrong length; home.spec Tab limit (+1 per card) sound.
Fix in review: world-trip CSS overflow-wrap anywhere -> break-word (BUG-0019); expectWholeWords moved to e2e/helpers/words.ts and run in the 320 px/200% world-trip test.
Tests: lint, typecheck, npm test 1242 + scripts pass; language+layout+home+world-trip x3 projects CI fonts 129/129
New backlog items: none
Blockers / needs from human: none
Retro note: a check that lives inside one spec file gets skipped by new pages; shared helpers get reused.

## Handoff — tech-lead — ENH-0045 (main CI fix forward)
Outcome: done. Main CI on 973cbc9 red: world-trip 320 px test (page 4-5 px too wide after my break-word change) x3 projects, and session-ended.spec check() race (radio gone after 401 -> /login). Fix: world-trip CSS/spec back to the developer's CI-green version; session-ended uses click().
Tests: lint; local x3 projects: world-trip + session-ended 41 pass, session-ended --repeat-each=5 66/66
Retro note: I merged before the branch CI on my review commit finished; wait for branch CI after review edits.

## Handoff — qa-engineer — ENH-0006, ENH-0009, ENH-0043, ENH-0037, BUG-0019, BUG-0021, TASK-0050, ENH-0039, ENH-0045
Outcome: partial. Done: ENH-0006, ENH-0009, ENH-0043, ENH-0037, ENH-0039, TASK-0050. Back to in-progress: BUG-0019 (nb "Premien|e mine" still split), BUG-0021 (card titles split; switches OK), ENH-0045 (BUG-0023)
Changed: chore/sprint-04-qa-1. Report team/test-reports/2026-12-08-sprint-04-batch1.md, backlog notes
Tests: full local e2e eed399b 505/0 (0 flaky); layout.spec x20 180/180; world-trip local 6 failed / 15 passed; probes 15/15; math property run 90,000 questions, 0 failures. Main CI 973cbc9 RED (7 failed)
New backlog items: BUG-0023 (S3), BUG-0024 (S4), BUG-0025 (S4), BUG-0026 (S4). No S1/S2
Blockers / needs from human: none
Retro note: the expectWholeWords "too long for its box" exception passes layouts that a kid still reads as broken words. Check named words in nb/fr explicitly.

## Handoff — developer — BUG-0019, BUG-0021, BUG-0025, TASK-0051 (round 2)
Outcome: done
Changed: branch fix/BUG-0019-word-breaks-r2; e2e/helpers/words.ts, e2e/layout.spec.ts, e2e/account-requests.spec.ts; src/client/styles.css, components/{home,rewards,language,admin,mascot}/*.css
Tests: expectWholeWords tightened (break allowed only for words wider than the screen; words sticking out of their box fail), red first on main CSS (7 mobile fails). Lint, typecheck, unit 1242 + scripts 47, build green. E2E CI fonts x3 projects: language+layout+home+home-new+account-requests+rewards+admin-users+mascot 220/220; world-trip+tell-time+math+a11y+auth+setup+admin-progress+french 201/201. GitHub Actions not run (billing).
New backlog items: none
Blockers / needs from human: none
Retro note: measuring against the screen width instead of the element's own box made the test catch what QA saw; vw-capped paddings/min font sizes fixed it without changing 100% text.

## Handoff — tech-lead — BUG-0019, BUG-0021, BUG-0025, TASK-0051 (review r2 + merge attempt)
Outcome: partial. Review PASS; merge blocked, items back to in-progress (not merged to main).
Review: vw-capped min font sizes accepted for WCAG 1.4.4 (at >=320 px and <=200% text no capped text is below body text; 100% unchanged; zoom unaffected); added max(1rem, ...) floor (8055a61). expectWholeWords and admin grid minmax(0,1fr) sound. Hyphens:auto rejected as alternative (Chromium Linux hyphenates fr/nb, not en).
Merge onto main 3c7a8d1: layout.spec kid pages fail on mobile at 100% text: "Mønsterjakt" app card (ENH-0046, nb 320 px) and locked "Unlocks at N XP" / "Se débloque à" wear buttons (ENH-0040, en/fr 375 px). Developer: merge main, fix both, rerun.
Tests: branch: lint, typecheck, unit 1242 + 47, e2e x3 CI fonts 229/229. Merged tree: unit 1393 + 47; e2e 241 passed, 3 failed (above).
New backlog items: none
Blockers / needs from human: none
Retro note: a stricter shared check must be rerun against everything merged since the branch base; pages added in parallel (ENH-0040/0046) failed it.

## Handoff — devops-engineer — v0.10.1 production release, TASK-0045
Outcome: done. Deploy production run 48071154380 (tag v0.10.1 at 234e284): Release guard success; Deploy success (Worker deployed 13:34:59 UTC, version d2798c58-c81d-4021-ab71-eaf60d6aaa6a); D1 migrations 0004_user_rewards + 0005_language_fr applied once without error at 13:34:48 UTC (Time Travel restore point 13:34:45Z); Smoke 11/11 in the Playwright container, health version 234e284.
Changed: chore/release-v0.10.1: CHANGELOG [0.10.1] - 2026-12-08 (only items in 234e284; sprint-04 items stay under [Unreleased]), runbook release-history row, TASK-0045 note (production smoke proof), this log.
Tests: production smoke 11/11 (job 147496141311); deploy gate lint + unit green in the run.
New backlog items: none
Blockers / needs from human: none. Row counts before/after 0005 were not taken (no production D1 access from the sandbox). Stray tags v0.8.0/v0.10.0 on 973cbc9 left as they are.
Retro note: the containerised smoke job took 1.3 min on production with no apt; the release guard stopped the red-CI tags as designed.

## Handoff — tech-lead — ENH-0046, ENH-0040 (review only, no merge: GitHub Actions billing block)
Outcome: done (both approved, merge when CI runs again; status stays in-review)
Ready heads: ENH-0046 origin/feat/ENH-0046-pattern-hunt 3713b54 (only team/ differs from main); ENH-0040 origin/feat/ENH-0040-otto-outfits-rebased fe3c486 (rebased on main 9b58378; original branch untouched)
Tests (local, CI fonts, 3 projects): ENH-0046 lint/typecheck/build OK, npm test 1337 + 47, e2e 526 passed 11 skipped; ENH-0040 lint/typecheck/build OK, npm test 1298 + 47, e2e 523 passed 11 skipped
Notes: x10 dropped from Pattern hunt level 3 accepted (cannot fit 0..1000). Merging the second of the two needs trivial CHANGELOG/sprint-log/french-check conflict resolution.
New backlog items: none
Blockers / needs from human: GitHub billing (Settings -> Billing and plans) so CI can run before merge
Retro note: running the full suite locally per branch worked well as a CI stand-in (~9 min each).

## Handoff — developer — ENH-0046 (Pattern hunt)
Outcome: done (in-review). Branch feat/ENH-0046-pattern-hunt, up to date with main 612767d (ENH-0037, ENH-0039, ENH-0045 World trip + CI fix)
Changed: src/apps/pattern-hunt/** (new game, 5 levels, shapes as inline SVG), icon, 1 registry line, e2e/pattern-hunt.spec.ts, e2e/home.spec.ts now identical to main (World trip's Tab-per-card change), CHANGELOG, french-check "Sprint 04"
Tests: lint, typecheck, build OK; npm test 1337 + 47 pass (95 new); CI fonts x3 projects pattern-hunt+world-trip+home+home-new+language+layout+session-ended 150/150; branch CI 48016397866 green (before merging World trip)
Deviation: no x10 on level 3 (6 terms of x10 cannot stay <= 1000); x2 and x3 only. 5 new fr strings marked * for TASK-0046
New backlog items: none
Blockers / needs from human: GitHub Actions jobs no longer start ("recent account payments have failed or your spending limit needs to be increased", main run 48066819150), so the final branch CI cannot run; the human must fix billing in GitHub Settings -> Billing and plans
Retro note: copying Math's shell kept the server/levels/result screen trivial; the home Tab-count test needs care with every new card.

## Handoff — developer — ENH-0040
Outcome: done (in-review). Branch feat/ENH-0040-otto-outfits, 5 outfits (no 3-item fallback needed)
Changed: migration 0006 (user_rewards.equipped), shared/rewards (outfits, canEquip, validateEquip), NOT_UNLOCKED code, db/rewards, routes/me (PATCH /api/me/rewards), login answer has equipped, Otto.tsx layers + outfit context, session, RewardPicture, RewardsPage picker, en/nb/fr
Tests: npm test 1253 + 47 pass (new: migration-0006, outfits route, shared outfits, Otto layers, picker); full e2e x3 projects CI fonts 511 pass / 0 fail / 11 skipped (incl. language + layout specs, new outfits.spec)
Updated expectations: track 10 -> 15 items (rewards unit/page/e2e), schema.test column, auth.test login shape (+equipped: null); migration-0005 test unchanged
New backlog items: none
Blockers / needs from human: GitHub Actions will not start any job (billing / spending limit), on main too: branch CI could not run
Retro note: putting the outfit in a React context inside Mascot meant no game folder had to change.

## Handoff — tech-lead — ENH-0046, ENH-0040 (merge to main)
Outcome: done. ENH-0046 merged as 94a22f1 (squash of 3713b54, folded with chore/sprint-04-review-2 c03c6a2): main CI 48074774728 success, Deploy staging 48074774755 success. ENH-0040 merged as 84a831f (squash of feat/ENH-0040-otto-outfits-rebased fe3c486 onto 94a22f1), pushed together with this bookkeeping commit; its main CI / Deploy staging run ids and results are in the tech-lead handback to the Scrum Master. Both items in-test.
Changed: main 94a22f1, 84a831f; CHANGELOG, team/sprints/sprint-03/french-check.md and sprint-04 log conflicts resolved keeping both sides (no conflict markers, git diff --check clean); team/backlog/ENH-0046.md, ENH-0040.md
Tests: ENH-0040 on the combined tree, local: lint, typecheck, build OK; npm test 1393 unit + scripts pass; CI fonts x3 projects outfits, pattern-hunt, mascot, rewards, home, home-new, layout, language, apps, a11y 195 passed (the rebase had no code conflicts, so no full e2e)
New backlog items: none
Blockers / needs from human: none
Retro note: one push per merge and waiting for CI in between kept main green at low CI cost. Every push to any branch starts CI, so bookkeeping goes in the same push as the merge.

## Handoff — developer — BUG-0019, BUG-0021, BUG-0025, TASK-0051 (round 3)
Outcome: done
Changed: branch fix/BUG-0019-word-breaks-r2 (merged origin/main 3c7a8d1; sprint log conflict kept both sides); src/client/components/home/home.css (.app-card__title max(1rem, min(1.5rem, 6.5vw))), src/client/components/rewards/rewards.css (track columns min 10.5rem: one column below 380 px; .reward__wear padding-inline 0.5rem); backlog notes
Tests: red first: layout.spec kid page 3 mobile fails reproduced. Lint, typecheck, unit 1393 + scripts 47, build green. E2E CI fonts x3 projects: language+layout+home+home-new+rewards+outfits+pattern-hunt+admin-users+admin-progress+mascot+world-trip 249/249. expectWholeWords unchanged.
New backlog items: none
Blockers / needs from human: none
Retro note: the locked outfit stays a disabled button (ENH-0040 AC says so); giving it room via the grid was enough, no markup change.

## Handoff — tech-lead — BUG-0019, BUG-0021, BUG-0025, TASK-0051 (review r3, merge)
Outcome: done. Review r3 PASS; merged to main as fb2d57b (squash of fix/BUG-0019-word-breaks-r2 d41a92d on main 3c7a8d1, main had not moved), pushed together with this bookkeeping commit; main CI / Deploy staging run ids in the tech-lead handback to the Scrum Master. All four items in-test.
Changed: main fb2d57b (styles.css, home/language/rewards/mascot/admin css, e2e helpers/words.ts, layout + account-requests specs); team/backlog/BUG-0019.md, BUG-0021.md, BUG-0025.md, TASK-0051.md
Tests: merged tree local: lint, typecheck OK; npm test 1393 unit + 47 scripts pass; CI fonts x3 projects layout, language, home, home-new, rewards, outfits, pattern-hunt, account-requests 148 passed, 2 skipped. No conflict markers, git diff --check clean.
New backlog items: none
Blockers / needs from human: none
Retro note: vw-capped sizes with a 1rem floor fixed new cards (Pattern hunt, outfits) with two lines of CSS; new pages with long words should run layout.spec on mobile before review.

## Handoff — qa-engineer — ENH-0045, BUG-0023, ENH-0046, ENH-0040 (QA batch 2)
Outcome: done. Report team/test-reports/2026-12-08-sprint-04-batch2.md, verdict GO for 3c7a8d1 (no open S1/S2).
Changed: branch qa/sprint-04-batch2 (report, backlog notes/statuses, this log)
Tests: on 3c7a8d1 local CI=1 with CI fonts: lint/typecheck green, npm test 1393 pass; full e2e x3 projects 532 passed / 0 failed / 0 flaky / 11 skipped; 43 temporary probes pass
Results: ENH-0045, ENH-0040, BUG-0023, BUG-0026 -> done. ENH-0046 -> in-progress (320/200 AC fails: BUG-0027, BUG-0028)
New backlog items: BUG-0027 (S3), BUG-0028 (S3), BUG-0029 (S4). Notes on BUG-0017, BUG-0022 (also in Pattern hunt)
Blockers / needs from human: none
Retro note: the e2e 320/200 tests pin one question kind, so large-text bugs on other kinds (4-shape blocks, 3-digit answers) only showed up in a sweep over every level.

## Handoff — developer — BUG-0027, BUG-0028 (Pattern hunt large text; unblocks ENH-0046)
Outcome: done
Changed: branch fix/BUG-0027-pattern-hunt-large-text (merged origin/qa/sprint-04-batch2 for the bug files; origin/main 77d64e4 up to date): src/apps/pattern-hunt/client/pattern-hunt.css (.ph-options--long like Math; shape blocks min(1.5rem, 8vw) and may wrap; two-part jumps may stack; .ph/.ph-why side padding min(1rem, 4vw)), App.tsx (--long class for number options >= 100), App.test.tsx (+1 unit), e2e/pattern-hunt.spec.ts (+3 fixed-seed tests: shape:4 at 320/200 en; dbl1 3-digit at 320/200 and 375/200 nb; page clock fixed to the seed, kid levelled via API rounds); backlog notes
Tests: red first: 3/3 new e2e failed (why box right edge 353; button spill 17/12 px). Lint, typecheck, build green; npm test 1394 + scripts 47 pass. E2E CI fonts x3 projects pattern-hunt+layout+language+mascot+a11y 147/147; pattern-hunt --repeat-each=3 --retries 0 x3 projects 75/75. expectWholeWords unchanged (not run on shape buttons: their only text is the 1 px screen-reader name).
New backlog items: BUG-0030 (S4, sticky "Got it" label split mid-word at 320/200 in nb)
Blockers / needs from human: none
Retro note: running expectWholeWords on the new screen found a ~90 px wide "How to think" box (rem paddings at 200% text) that the scrollWidth check alone missed.

## Handoff — tech-lead — BUG-0027, BUG-0028, ENH-0046 (review, merge)
Outcome: done. Review PASS; merged to main as 96db47d (squash of fix/BUG-0027-pattern-hunt-large-text 6e55a06 on 77d64e4; includes QA batch 2 report and backlog statuses). BUG-0027, BUG-0028, ENH-0046 in-test. CI / Deploy staging run ids are in the tech-lead handback.
Changed: main 96db47d (pattern-hunt.css, App.tsx, App.test.tsx, e2e/pattern-hunt.spec.ts, team/ QA batch 2 files); team/backlog/BUG-0027.md, BUG-0028.md, ENH-0046.md
Tests: merged tree: lint, typecheck, build OK; npm test 1394 + 47 scripts pass; CI fonts x3 projects pattern-hunt, layout, language, mascot, a11y 147 passed. No conflict markers, git diff --check clean.
New backlog items: none
Blockers / needs from human: none
Retro note: fixing the page clock at a constant seed keeps the tests on random rounds deterministic and not tied to today's date.

## Handoff — tech-writer — v0.11.0 release docs (ENH-0006, ENH-0009, ENH-0037, ENH-0039, ENH-0040, ENH-0043, ENH-0045, ENH-0046, BUG-0019, BUG-0021, BUG-0023, BUG-0025, BUG-0026, BUG-0027, BUG-0028, TASK-0050, TASK-0051)
Outcome: done (draft docs for v0.11.0 at candidate d74773d; not merged, not tagged)
Changed: branch docs/release-v0.11.0: CHANGELOG.md ([0.11.0] - 2026-12-08 draft with Added/Changed/Fixed, empty [Unreleased]); team/sprints/sprint-04/release-notes-v0.11.0.md (nb + en); docs/user-guide.md (Ask for an account with real labels, World trip, Pattern hunt, My rewards and Otto's outfit); docs/admin-guide.md (Approve or reject account requests with real steps); docs/runbook.md (v0.11.0 "pending" release-history row with migration 0006 and rollback note per ENH-0040; account-request limits no longer "planned"); docs/README.md index
Tests: docs only, no code run. git diff --check clean. Labels, limits (3/hour, 20 pending, 30 days, 400 reward XP/day) and level names checked against src/ on d74773d. French check: script over every fr string changed in 234e284..d74773d (268), 0 missing from sprint-03/french-check.md (tooFast lines are listed with the count filled in)
New backlog items: TASK-0054 (stale docs: README production/languages, user guide without Math/French/sounds, ENH-0008 still "planned"). TASK-0053 was already taken on origin/claude/adoring-heisenberg-w3t7s9
Blockers / needs from human: none. Before tagging: BUG-0019, BUG-0021, BUG-0025, TASK-0051, BUG-0027, BUG-0028 and ENH-0046 are still in-test; the [0.11.0] section lists them and must drop any that do not reach done. Release date and runbook row are placeholders until devops deploys
Retro note: backlog IDs are allocated per branch, so parallel branches can hand out the same ID; check remote branches before filing.

## Handoff — qa-engineer — BUG-0019, BUG-0021, BUG-0025, TASK-0051, BUG-0027, BUG-0028, ENH-0046 (release candidate v0.11.0)
Outcome: done. Report team/test-reports/2026-12-08-sprint-04-rc.md, verdict **GO** for d74773d as v0.11.0 (no open S1/S2, no regression vs v0.10.1).
Changed: branch qa/sprint-04-rc (report, backlog notes/statuses, 5 new bugs, this log)
Tests: d74773d local CI=1, CI fonts: lint, typecheck, build green; npm test 1394 + 47 scripts pass; full e2e x3 projects 541 passed / 0 failed / 0 flaky / 11 skipped (8.2 min); CI 48088363072 and Deploy staging 48088363344 green; migration 0006 on a fresh D1 and on a D1 with v0.10.1 schema and data (rows kept, equipped NULL, cascades OK); 5 temporary probes pass (whole-word sweep, outfits API, request -> approve)
Results: BUG-0019, BUG-0021, BUG-0025, TASK-0051, BUG-0027, ENH-0046 -> done. BUG-0028 -> in-progress (1-2 digit answers overlap the next button after a pick at 320/200)
New backlog items: BUG-0031 (S3), BUG-0032 (S3), BUG-0033 (S4), BUG-0034 (S4), BUG-0035 (S4). Notes on BUG-0017, BUG-0029
Blockers / needs from human: production release (v0.11.0) needs the usual go via the Scrum Master; apply D1 migration 0006 before the deploy
Retro note: a generic whole-word sweep over all text elements, plus a v0.10.1 comparison build, separated real regressions from older large-text debt in minutes. The e2e checks only covered 3-digit answers, so the 2-digit overlap slipped through again.

## Handoff — devops-engineer — v0.11.0 production release (ENH-0006, ENH-0009, ENH-0037, ENH-0039, ENH-0040, ENH-0043, ENH-0045, ENH-0046, BUG-0019, BUG-0021, BUG-0023, BUG-0025, BUG-0026, BUG-0027, BUG-0028 partial, TASK-0050, TASK-0051)
Outcome: done. v0.11.0 (`d74773d`) is live on production https://skillquest.eikeli.workers.dev (staging: https://skillquest-staging.eikeli.workers.dev).
Changed: Deploy production run 48169945300 (tag v0.11.0, created by the human) green: Release guard ✅ (tag on main, staging run of d74773d green); D1 migration `0006_user_rewards_equipped` applied exactly once ✅ at 21:54:42 UTC (only pending migration); Worker version `7174c1df-6750-4b44-a3f5-2174538a192d` deployed 21:54:50 UTC; PIN_PEPPER kept; no admin setup code (1 admin). Time Travel restore point: 2026-12-08T21:54:40Z (start of the migration step). Bookkeeping commit on main (via chore/release-v0.11.0): merged docs/release-v0.11.0 and qa/sprint-04-rc (log.md conflict, both sides kept), runbook v0.11.0 row filled in, CHANGELOG [0.11.0] marked released (BUG-0028 dropped from the line: still in-progress), release notes/README status released, release notes on 17 backlog items.
Tests: production smoke 11/11 passed in the `mcr.microsoft.com/playwright:v1.65.1-noble` container (job 147846989911), incl. `/api/health` = `d74773d` (EXPECTED_VERSION). Direct curl from the agent sandbox is blocked by the egress proxy, so the health check comes from the smoke job.
New backlog items: none
Blockers / needs from human: none. BUG-0028 is partly shipped (3-digit answers fit; 1-2 digit overlap at 320/200 remains) and stays in-progress for sprint 05.
Retro note: one merge commit with both release branches as parents plus the bookkeeping keeps main CI to a single run.

## Handoff — developer — BUG-0028, BUG-0031, BUG-0032 (follow-up, not in v0.11.0)
Outcome: done (all three in-review)
Changed: branch fix/BUG-0031-large-text-games (from d74773d + merge of qa/sprint-04-rc): pattern-hunt.css, math.css, tell-time.css, styles.css (`.app-host` side padding only), e2e pattern-hunt/math/tell-time specs, CHANGELOG
Tests: lint, typecheck, build OK; npm test 1394 + 47 scripts pass; CI fonts x3 projects pattern-hunt, math, tell-time, layout, language, a11y: 216 passed, 0 failed, 0 flaky. The 9 new fixed-seed 320/200 tests (PH L1-4 + L1 at 375, Math L1/8/11, Tell the time L5 nb) failed on the old CSS first; no existing check loosened
New backlog items: none
Blockers / needs from human: none. Tech-lead: Pattern hunt grid adds a 40% floor to the agreed pattern (keeps 2x2 on wide screens instead of 3+1); `.app-host` padding touches every game page
Retro note: the game page frame's 1.5rem padding (48 px at 200%) caused most of the squeeze; fixing it once helped all three games.

## Handoff — tech-lead — BUG-0028, BUG-0031, BUG-0032 (review + merge)
Outcome: done. PASS; merged to main as 1a866cb (squash of fix/BUG-0031-large-text-games 7a9e41d on feb9c21, v0.11.0 bookkeeping kept). All three in-test.
Decisions: (a) Pattern hunt 40% floor accepted: it caps the grid at 2 columns (2x2 on wide screens, never 3+1) and 1 column at 320/375 px with 200% text. (b) Shared `.app-host` padding-inline min(1.5rem, 4vw) accepted: same idiom as BUG-0025, only ever narrows the frame, full suite green on every game page.
Changed: main (code, e2e, CHANGELOG, backlog notes). Review fixes: removed a dead duplicate `.ph-option` rule; corrected the `.app-host` comment. Conflicts (CHANGELOG, BUG-0028, this log) resolved keeping both sides.
Tests: lint, typecheck, build OK; npm test 1394 + 47 scripts; full e2e x3 projects with CI fonts 568 passed, 0 failed, 0 flaky, 11 skipped.
New backlog items: none
Blockers / needs from human: none
Retro note: the QA whole-word sweep made the fix measurable; merging only after release bookkeeping CI went green kept main to one run per change.

## Handoff — tech-lead — BUG-0036, TASK-0055 (filed after the BUG-0031 merge)
Outcome: done. Coordinator's note (math.spec.ts:468 failed on CI attempt 1 of feb9c21) arrived after 1a866cb was pushed, so it is filed as a new item instead of a send-back.
Changed: branch chore/sprint-04-tl-followups (BUG-0036 S3 app-math, ready, S: Math 2-column grid with 1-2 digit answers at 320/200, same fix as BUG-0028, plus a fixed seed for math.spec.ts:468; TASK-0055 S, ready: flaky admin-progress.spec.ts:128 desktop)
Tests: none (backlog only)
New backlog items: BUG-0036, TASK-0055 (IDs checked against all remote branches)
Blockers / needs from human: none
Retro note: random-seed layout tests hide large-text gaps until CI happens to draw the bad case; every 320/200 test should use a fixed seed.

## Handoff — developer — BUG-0036, TASK-0055
Outcome: done (both in-review)
Changed: branch fix/BUG-0036-math-grid (from 1272088 + origin/chore/sprint-04-tl-followups 7e1cf8c, fast-forward). 1a4debc BUG-0036: math.css `.m-options` always auto-fit `minmax(max(40%, min(100%, 6.5rem)), 1fr)`, `.m-option` flex-wrap, `--long` font only; math.spec.ts BUG-0036 test uses fixed seeds (level 11, 1-2 digit at 320/375 px, 3-digit at 320 px, plus 2x2 at 100% text); CHANGELOG line. d23cb8e TASK-0055: admin-progress.spec.ts adds the `/api/me` route before `goto`.
TASK-0055 root cause: page.route added right after goto turns on interception while the page's own fetch of /api/admin/progress starts; Playwright then never reports that request, and waitForResponse (no timeout) hangs to the 90 s test timeout. Seen in 4 CI runs; a local probe missed 14 of 120 responses with a late route, 0 of 120 with the route added first. No checks changed.
Tests: lint, typecheck, build green; npm test 1394 + 47 scripts pass; new BUG-0036 tests failed on the old CSS (12 px spill) and pass now; admin-progress --repeat-each=10 --retries 0 on desktop: 30/30 pass; full e2e x3 projects with CI fonts: 574 passed, 0 failed, 0 flaky, 11 skipped.
New backlog items: none
Blockers / needs from human: none
Retro note: the CI server log showed the page did fetch the data, which pointed to Playwright losing the event, not the app.

## Handoff — tech-lead — BUG-0036, TASK-0055 (review + merge)
Outcome: done. PASS; merged to main as a7e7cb8 (squash of fix/BUG-0036-math-grid 5fc1db2 on 1272088). Both in-test.
Review: Math `.m-options` grid is the same rule as Pattern hunt (40% floor, auto-fit); seeds come from the constant SEED, not today's date; no checks loosened (2x2 at 100% text and no-overlap checks added). Route-before-goto: only openAdmin waits on a page-load response; other specs' late `/api/me` routes are followed only by click-triggered waits, so left as is.
Changed: main (math.css, App.tsx comment, math.spec.ts, admin-progress.spec.ts, CHANGELOG, backlog).
Tests: lint, typecheck, build OK; npm test 1394 + 47 scripts; e2e math, admin-progress, layout, a11y x3 projects with CI fonts: 114 passed, 0 failed, 0 flaky.
New backlog items: none
Blockers / needs from human: none
Retro note: a clear root-cause note with a probe count (14/120 vs 0/120) made the flaky-test review quick.

## Handoff — qa-engineer — BUG-0028, BUG-0031, BUG-0032, BUG-0036, TASK-0055, BUG-0013 (sprint 04 closing)
Outcome: done. **Verdict: GO** for 29fa306 as v0.11.1 (no open S1/S2/S3). Report: team/test-reports/2026-12-08-sprint-04-closing.md
Changed: team/backlog (BUG-0028, 0031, 0032, 0036, TASK-0055, BUG-0013 -> done; notes on BUG-0017, 0022, 0029, 0030, 0033, 0034, 0035; new BUG-0037), test report, this log (branch qa/sprint-04-closing)
Tests: local CI=1 build of 29fa306, CI fonts: lint, typecheck OK; npm test 1394 + 47 scripts; full e2e x3 projects 574 passed / 0 failed / 0 flaky / 11 skipped; admin-progress --repeat-each=10 --retries=0 x3 projects 90/90; QA probes (game + page sweep at 320/200, 375/200, 320/100 en/nb/fr; 2x2 at 100% on phone/tablet/desktop) 46 passed. CI 48187242230 and Deploy staging 48187242261 green.
New backlog items: BUG-0037 (S4, World trip 3+1 answers and mid-word splits on tablet/desktop, pre-existing)
Blockers / needs from human: none
Retro note: Reusing the RC whole-word probe plus a per-button spill/overlap/grid check made the 4-game x 3-language x 3-size sweep a 4-minute run.

## Handoff — devops-engineer — v0.11.1 production release (BUG-0013, BUG-0028, BUG-0031, BUG-0032, BUG-0036, TASK-0055)
Outcome: done
Changed: production Worker `skillquest` (https://skillquest.eikeli.workers.dev) now runs `29fa306` (tag v0.11.1, Deploy production run 48237927408, Worker version `bb163b7c-38da-42f9-9603-67a9804ea726`, deployed 05:44:33 UTC). Release guard passed (tag on main, staging deploy of `29fa306` green). D1: "No migrations to apply"; restore point if ever needed 2026-12-09T05:44:23Z. `PIN_PEPPER` kept; 1 admin, no setup code. On main: merged `qa/sprint-04-closing` (closing test report, backlog statuses, BUG-0037), CHANGELOG `[0.11.1] - 2026-12-09` with an empty [Unreleased], runbook release-history row v0.11.1, "Released to production in v0.11.1" notes on the 6 items. Staging: https://skillquest-staging.eikeli.workers.dev (unchanged).
Tests: production smoke 11/11 in the `mcr.microsoft.com/playwright:v1.65.1-noble` container (job 148078908465, about 1.2 min) incl. `/api/health` = `29fa306` via EXPECTED_VERSION; deploy job's lint/unit/script tests green. Main CI after the bookkeeping push: see Scrum Master handoff.
New backlog items: none
Blockers / needs from human: none
Retro note: Tag-push deploy with the guard and the Playwright container ran end to end in 4.5 min with no manual steps; the sandbox proxy blocks workers.dev, so the live checks rely on the CI smoke job.

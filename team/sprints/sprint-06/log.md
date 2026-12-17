# Sprint 06 — log

## Handoff — tech-lead — refinement (TASK-0061, ENH-0048, ENH-0011, ENH-0020, BUG-0041, BUG-0040, BUG-0022, BUG-0030, ENH-0054, BUG-0039)
Outcome: done
Changed: main fast-forwarded to 853eda8 (sprint-06 plan) + refinement commit: 10 backlog items, `team/sprints/sprint-06/tech-lead-input.md`, this log.
Tests: none (team/ files only; paths-ignore skips CI).
New backlog items: none
Blockers / needs from human: none. Risk for SM: staging has 0 admins; devops must bootstrap a staging admin + test kid before QA.
Retro note: Re-refining old items (ENH-0011) against current main caught missing fr, rollback and setRoundInProgress gaps.

## Handoff — developer — ENH-0011
Outcome: done (in-review)
Changed: branch `feat/ENH-0011-match-clock`; src/apps/tell-time/** (logic/digital.ts, logic/match.ts, roundTimes split in questions.ts, server mode field, App picker + match screen, AnalogClock decorative mode, css, en/nb/fr), e2e/tell-time.spec.ts; plus one picker tap in e2e/back-to-menu, french, sounds specs (no assertion changed); CHANGELOG; sprint-03/french-check.md.
Tests: lint, typecheck, build green; unit 1739/1739 + scripts 82/82; e2e tell-time, back-to-menu, layout, language, a11y, french, sounds on 3 projects with CI fonts: 243 passed, 0 failed, 0 flaky.
New backlog items: none filed (proposed below)
Blockers / needs from human: none
Proposed items (for SM/TL to file): (1) bug S4, tell-time: fr 0-star result line "Bel entraînement ! On recommence ?" sticks out at 320 px / 200% (mobile text autosizing boosts it to 36 px; pre-existing, Read the clock too). (2) bug S4, mascot: Otto's game bubble splits "Nesten!" / "sammen." mid-word at 320/200 (shared GameMascot, seen in screenshots).
Retro note: the picker changed the entry of 4 other specs; a shared "open game" e2e helper would have kept that to one line.
## Handoff — devops-engineer — TASK-0061
Outcome: done (in-review, not merged)
Changed: branch `chore/TASK-0061-e2e-shards` (69be846): `.github/workflows/ci.yml` (e2e -> matrix `e2e-shard` [1,2,3], `--shard=n/3`, fail-fast false, 20 min each, artifact `playwright-report-e2e-shard-n`; aggregate job `e2e` named `E2E`, needs + `if: always()`), `scripts/release-guard.test.mjs` (layout drift test), `docs/runbook.md` (CI), `docs/testing.md`.
Tests: branch CI 49660132323 green. Shards 7m57s / 6m32s / 8m09s (e2e steps 6.7 / 5.7 / 7.1 min), 724 passed (682 unique; each shard also runs local-d1 setup + zero-admin teardown), 0 failed. CI wall clock 8m15s, was 18-20 min. Script tests 83/83, lint clean.
Unchanged: still one ci.yml run per commit (release guard reads its conclusion); deploy-staging.yml triggers on push to main as before.
New backlog items: none
Blockers / needs from human: none for this item. Staging admin restore (tech-lead-input Risks) is still open and is not part of this item.
Retro note: `playwright test --list --shard=n/3` showed before pushing that setup/teardown projects run in every shard, so per-runner D1 stayed safe.

## Handoff — tech-lead — TASK-0061 (review + merge)
Outcome: done (approved, squash-merged to main, item in-test)
Changed: main = 5bfa450 + squash of chore/TASK-0061-e2e-shards (ci.yml shards + E2E aggregate, release-guard drift test, runbook/testing lines).
Tests: branch CI 49660132323 green (3 shards + E2E); release-guard.test.mjs 23/23 locally. Main CI + Deploy staging run IDs/times: in the SM handoff (main pushed once, so not recorded here).
Review: aggregate uses needs.e2e-shard.result != success (covers failure/cancelled/skipped); one ci.yml run per commit; artifacts unique per shard. AC3 proven by reading, not a forced red run.
New backlog items: none
Blockers / needs from human: none
Retro note: Devops' handoff with per-shard times and test counts made the review a 10-minute job.

## Handoff — developer — ENH-0020
Outcome: done (in-review)
Changed: branch `feat/ENH-0020-daily-goal` (from origin/main 5bfa450): new `migrations/0007_user_daily_goal.sql`, `src/shared/daily-goal.ts`, `src/worker/db/daily-goal.ts`, `GET /api/me/daily-goal`, `dailyGoal?` on the results answer (`src/apps/types.ts`), home card `DailyGoal.tsx` + host `DailyGoalNotice.tsx`, home.css, en/nb/fr `home.json`, `e2e/daily-goal.spec.ts`, home lines in layout/language specs, runbook migration + rollback, CHANGELOG, fr rows in sprint-03 french-check. No game code touched.
Tests: lint, typecheck, build OK; vitest 1685/1685 (105 files); test:scripts 82/82; e2e daily-goal 45/45 on 3 projects; e2e home, home-new, rewards, back-to-menu, layout, language, a11y + all 5 game specs on 3 projects with CI fonts: 375 passed, 21 skipped, 0 failed.
New backlog items: none
Blockers / needs from human: none. For SM/tech-lead: AC1 wants "0 of 3 rounds today" while the description says "no number 0 shown"; I followed the AC (0 is never shown for days in a row). Added key `dailyGoal.reached` (notice text) and fr `progress_one` ("1 partie"), both in the french-check.
Retro note: Two exact-shape route tests (apps, apps-preview) needed the new `dailyGoal` field added; the 320/200 e2e caught "reached!" breaking mid-word in the notice before review.

## Handoff — tech-lead — ENH-0020 (review + merge)
Outcome: done (approved, squash-merged to main as 979b51d, item in-test)
Changed: squash of feat/ENH-0020-daily-goal on 7154fe1, plus review fixes: fr "round" = "manche" (home.json, DailyGoal.test, daily-goal/language e2e, french-check rows); item description + Strings table aligned (AC1 "0 of 3" kept; never "0/1 days in a row"; keys `reached`, `progress_one/_other` approved).
Tests: lint, typecheck, build OK; vitest 1685/1685; test:scripts 83/83; e2e daily-goal, home, home-new, layout, language, a11y on 3 projects, CI fonts: 165 passed, 0 failed. Main CI 49668110461 on 77a2f08 RED: e2e/mascot.spec.ts used an unnamed `heading level 2` on home, which now also matches the daily-goal card title (3 tests x 3 shards). Fixed forward: mascot spec aims at `#games-title` and adds the card to its 200 % overlap check; mascot/daily-goal/home/home-new/layout/language/a11y 192/192 on 3 projects. Deploy staging 77a2f08 green.
Review: server counts only its own xpAwarded; upsert atomic in the round batch (2 at once both count); new table only, so v0.12.0 rollback ignores it; ON DELETE CASCADE tested; GET /api/me/daily-goal is per signed-in user, 401 signed out.
New backlog items: none
Blockers / needs from human: none
Retro note: The developer flagging the AC/description clash and the new keys up front made the decisions quick.

## Handoff — developer — BUG-0039
Outcome: done
Changed: branch `fix/BUG-0039-compare-dup` (server.ts, logic/fractions.ts exports `roundKey`, server.test.ts, CHANGELOG).
Tests: new server tests red before the fix, green after; lint, typecheck, unit (1634) and build green on the ENH-0048 branch that contains it. E2E: see ENH-0048.
New backlog items: none
Blockers / needs from human: none
Retro note: The client already had the right key; exporting it was the whole fix.

## Handoff — developer — ENH-0048
Outcome: done
Changed: branch `feat/ENH-0048-equal-fractions` (built on `fix/BUG-0039-compare-dup`): src/apps/fraction-bakery/** (logic, server, App, Pictures, css, en/nb/fr), e2e/fraction-bakery.spec.ts, CHANGELOG, fr rows in sprint-03/french-check.md.
Tests: lint, typecheck, build green; unit 1634/1634 + scripts 82/82; e2e fraction-bakery, back-to-menu, layout, language, a11y on 3 projects with CI fonts: 171 passed, 18 skipped (one-project viewport tests).
New backlog items: none
Blockers / needs from human: none. For tech-lead: blank is 'n'|'d'|'pic' (pic = picture choice); French "parts colorées" kept as in the item, the rest of the game says "coloriées" (flagged in french-check).
Retro note: Screenshots at 320/200% caught bars squeezed by the fraction column that the size checks did not.

## Handoff — tech-lead — BUG-0039, ENH-0048 (review + merge)
Outcome: done (approved, squash-merged to main as 28820ba BUG-0039 and fdaad6f ENH-0048, both in-test)
Changed: merged on 3cacb43 (after ENH-0020 + its mascot e2e fix). Review fixes: fr `why.cutEvery` "parts colorées" -> "parts coloriées" (as elsewhere in the game) + french-check row; runbook rollback line for Fraction bakery levels 4-5 (v0.12.x clamps a stored 4-5 to 3 via `clampFractionLevel`; an open L4/5 round gets 400 once).
Tests (merged tree): lint, typecheck, build OK; vitest 1707/1707; test:scripts 83/83; e2e fraction-bakery, back-to-menu, layout, language, a11y, daily-goal on 3 projects, CI fonts: 204 passed, 18 skipped, 0 failed. Main CI + Deploy staging: in the SM handoff (main pushed once).
Review: server recomputes every answer (equiv exact with the shown number fixed, simplify = same size + gcd 1, chosen 1..48, k 2..4); forged rounds 400, nothing stored; roundKey treats every form of one equiv pair as one question.
New backlog items: none (Otto's squeezed bubble in Fraction bakery noted on BUG-0017)
Blockers / needs from human: none
Retro note: Stacked branches squash-merge cleanly only by applying the delta on top of the first squash; plan that up front.

## Handoff — tech-lead — ENH-0011 (review + merge)
Outcome: done (in-test). Review passed; squash-merged as e33f6cc on main d1ee2cf (after ENH-0020 and BUG-0039+ENH-0048).
Changed: main e33f6cc (ENH-0011), plus this bookkeeping commit; BUG-0042 filed; BUG-0017 note.
Tests: lint, typecheck, build green; unit 1834/1834 + scripts 83/83; e2e tell-time, back-to-menu, french, sounds, layout, language, a11y, mascot, daily-goal on 3 projects with CI fonts: 303 passed, 0 failed, 0 flaky.
New backlog items: BUG-0042 (S4, fr 0-star result line overflows at 320/200)
Blockers / needs from human: none
Retro note: the merge queue stalled overnight with main red; a blocked queue needs one owner watching main.

## Handoff — developer — BUG-0041
Outcome: done (in-review)
Changed: `fix/BUG-0041-reward-notice`: `src/client/components/rewards/rewards.css`, new `e2e/reward-notice.spec.ts`, CHANGELOG. `RewardNotice.tsx` unchanged (unit render contract unchanged).
Tests: lint, typecheck OK; unit 1612/1612 + scripts 82/82; build OK; e2e reward-notice, rewards, layout, language, world-trip, a11y on desktop/mobile/tablet with CI fonts: 141 passed, 3 skipped, 0 failed. New spec failed 3/3 (en/nb/fr) before the fix. Desktop 100 % notice pixel-identical to main except animation frames.
New backlog items: none
Blockers / needs from human: none
Retro note: stepping a pinned page clock 2 s per answer gives a fixed-seed round that still earns XP.

## Handoff — developer — BUG-0040
Outcome: done (in-review)
Changed: `fix/BUG-0040-flag-emblems` (from main 7154fe1): `src/apps/world-trip/data/flags.ts` (+ `flags.test.ts`), CHANGELOG. `Flag.tsx` untouched; HR is clipped in data (plain paths, no clipPath/ids), CSP unchanged.
Tests: lint, typecheck OK; unit 1617/1617 + scripts 83/83; build OK; e2e world-trip, a11y, layout, language, rewards, csp on 3 projects with CI fonts: 132 passed, 3 skipped, 0 failed. Other 42 flags byte-identical; world-trip chunk 8.2 KB gzip (was 7.6, budget 15). Before/after sheet checked against the real SI/HR/MD arms.
New backlog items: none
Blockers / needs from human: none
Retro note: a data-side polygon clip avoided touching Flag.tsx and the unique-id problem entirely.

## Handoff — tech-lead — BUG-0041, BUG-0040 (review + merge)
Outcome: done (approved, squash-merged to main as 1ac827b BUG-0041 and f54c237 BUG-0040 on 7f5c687, items in-test)
Changed: rewards.css + e2e/reward-notice.spec.ts; flags.ts + flags.test.ts. Review change: seedLearner language type widened to 'nb'|'en'|'fr' (e2e/helpers/seed.ts), cast dropped in reward-notice.spec.
Tests: lint, typecheck, build OK; vitest 1839/1839; test:scripts 83/83; e2e reward-notice, rewards, world-trip, layout, language, a11y, csp on 3 projects, CI fonts: 153 passed, 3 skipped, 0 failed. Main CI + Deploy staging: in the SM handoff (main pushed once).
Review: BUG-0041 desktop 100% notice rebuilt with main's CSS vs the fix: same layout (diffs are animation frames only). BUG-0040 rendered large: SI 6-point stars, HR chequer clipped in data inside the shield (no clipPath, accepted), MD eagle recognisable and respectful; only HR, MD, SI changed of 45 flags; world-trip chunk 8215 B gzip (budget 15 KB).
New backlog items: none. For QA (non-blocking): BUG-0041 title font-size min(1.375rem, 8vw) means text-only 200% at 320 px gives ~26 px, not 44 px; page zoom scales normally.
Blockers / needs from human: none
Retro note: Rebuilding with main's CSS was needed for the before/after check, because CI-mode e2e serves dist, not the source.
## Handoff — developer — BUG-0017, BUG-0042
Outcome: done (in-review), branch `fix/BUG-0017-otto-bubble`
Changed: src/client/components/mascot/{GameMascot.tsx,mascot.css,GameMascot.test.tsx}, src/apps/tell-time/client/tell-time.css, e2e/mascot.spec.ts, e2e/tell-time.spec.ts, CHANGELOG.
Fix: GameMascot is a CSS size container; below 15em Otto's line moves under him (all 5 games). BUG-0042 root cause was the global `.hello p` (max-width 32rem, 1.125rem) out-ranking `.tt-result__otto`, not autosizing; now `.tt-result .tt-result__otto` with font-size min(1.125rem, 8vw).
Tests: lint, typecheck, build green; unit 1835/1835 + scripts 83/83; e2e mascot, layout, a11y, tell-time, math, pattern-hunt, world-trip, fraction-bakery, outfits, sounds, french, language on 3 projects, CI fonts: 375 passed, 21 skipped, 0 failed, 0 flaky.
After rebase on main 1d9b7e1: unit 1840/1840 + scripts 83/83; e2e mascot, tell-time, layout, a11y, world-trip, rewards on 3 projects: 189 passed, 3 skipped, 0 failed.
New backlog items: none. Proposed: S4 enh, `.hello p` in src/client/styles.css silently overrides max-width/font-size of any single-class `p` rule inside games (also Otto's 18rem cap).
Blockers / needs from human: none
Retro note: the "autosizing" diagnosis was wrong; listing the rules that match the element in place found the real cause in minutes.
## Handoff — tech-lead — BUG-0017, BUG-0042
Outcome: done, squash-merged as f290984 on main 1d9b7e1; both items in-test (QA on staging).
Review: lint, typecheck green; unit 1840/1840 + scripts 83/83. e2e mascot, a11y, tell-time, layout, language on 3 projects, CI fonts, built app: 213 passed, 0 failed.
Normal text: before/after screenshots (5 games with Otto + tt 0-star result, en/fr, desktop/mobile/tablet, rebuilt in between): 36/36 identical apart from one run-to-run noise diff on "Got it" (a re-run matched main).
New e2e fails on main's CSS: BUG-0017 in en/nb/fr, BUG-0042 in fr (en/nb fit already).
Container queries: Chrome 105+, Safari 16+, Firefox 110+, already used in home.css/language.css; older browsers keep the old one-row layout.
New backlog items: ENH-0055 (`.hello p` overrides game `p` rules, S4, value 2, effort S).
Blockers / needs from human: none
Retro note: screenshot diffs need two runs of one side to tell noise from change.

## Handoff — developer — ENH-0054
Outcome: done (in-review)
Changed: branch `feat/ENH-0054-error-leave` on main 1d9b7e1: error branch of the 5 `src/apps/*/client/App.tsx` (own "Back to the start page" removed there; `result.home` kept for the result screen), the 5 App tests, `e2e/back-to-menu.spec.ts` (new per-game "could not save" case, Fraction bakery included), CHANGELOG.
Tests: lint, typecheck, build green; unit 1839/1839 + scripts 83/83 (after rebase); e2e on 3 projects, CI fonts: 5 game specs + back-to-menu + layout + a11y + mascot + daily-goal 297 passed / 21 skipped / 0 failed (on 7f5c687), back-to-menu + world-trip again after the rebase 114 passed / 0 failed.
New backlog items: none
Blockers / needs from human: none
Retro note: The host's existing confirm made this a pure removal; the e2e retry path (route 500, then continue) is reusable.

## Handoff — tech-lead — ENH-0054 (review + merge)
Outcome: done, squash-merged as db04f3c on main ff963b4 (after BUG-0017); ENH-0054 in-test.
Review: error branch only, result screen unchanged; dialog + "Keep playing" + "Try again" covered per game in back-to-menu.spec (route 500 then continue, same body resent).
Tests (merged tree): lint, build OK; unit 1840/1840 + scripts 83/83; e2e back-to-menu, tell-time, mascot on 3 projects, CI fonts: 195 passed, 0 failed. Main CI / Deploy staging: see the BUG-0022 handoff below.
Conflicts: sprint log only (kept both sides); CHANGELOG merged cleanly.
New backlog items: none
Blockers / needs from human: none
Retro note: stacking BUG-0022 on ENH-0054 made the two merges trivially ordered.

## Handoff — developer — BUG-0022, BUG-0030
Outcome: done (in-review)
Changed: branch `fix/BUG-0022-got-it`, stacked on `feat/ENH-0054-error-leave` (9fb4e5b, on main 1d9b7e1); merge ENH-0054 first. New `src/client/components/game/GotIt.tsx` (WhyRegion + useAnswerFocus/focusExplanation), `.game-got-it`/`.game-why` in game.css, 5 sticky rules removed, 5 App.tsx (+ tests), `src/apps/conventions.test.ts` (no sticky/fixed in src/apps CSS), new `e2e/helpers/got-it.ts` used by the 5 game specs, CHANGELOG.
Tests: lint, typecheck, build green; unit 1856/1856 + scripts 83/83; e2e on 3 projects with CI fonts (5 game specs + back-to-menu + layout + a11y + mascot + daily-goal): 441 passed, 21 skipped, 0 failed, 0 flaky.
Updated old assertions to the new focus rule (explanation focused, Tab = Got it): 5 in tell-time.spec, 1 in back-to-menu keyboard test, 5 in the tell-time App test.
New backlog items: none
Blockers / needs from human: none
Retro note: Vitest returns '' for every CSS import (also ?raw), so a CSS conventions test must read the files from disk; check a new guard test goes red first.

## Handoff — tech-lead — BUG-0022, BUG-0030 (review + merge)
Outcome: done, squash-merged as f1bcfb4 on main 49ddc4e; BUG-0022 + BUG-0030 in-test. ENH-0054 main runs: CI 49803603801, Deploy staging 49803602456, both green.
Review fix: branch CI 49760184613 was red. e2e/french.spec.ts (320/200) still asserted the old sticky "Got it" in view, so I moved it to the new rule (explanation focused, Tab = Got it). The 12 other changed assertions are all real rule changes (old: Got it focused/in view; new: explanation focused, then Tab), none weakened.
a11y: WhyRegion (role=region, aria-label, tabIndex -1) inside the unchanged live region; focus({preventScroll}) plus a conditional scroll keeps the picture top in view; no trap (Tab goes on to Got it).
Conventions test goes red with the old sticky rule and with 'position :FIXED'. Desktop 1280x800: content boxes identical, only Got it moved.
Tests (merged tree): lint, build OK; unit 1857/1857 + scripts 83/83; e2e 5 games, back-to-menu, french, mascot, layout, language, a11y on 3 projects, CI fonts: 491 passed, 21 skipped, 0 failed, 1 flaky (seed login, unrelated).
Conflicts: e2e/tell-time.spec.ts (BUG-0042 block + describeGotIt), CHANGELOG, sprint log. All kept both sides.
New backlog items: none
Blockers / needs from human: none
Retro note: the developer's run skipped french.spec, which had an old-rule assertion. When a UI rule changes, grep every spec for it, not only the owned ones.

## Handoff — tech-writer — v0.13.0 docs (ENH-0011, ENH-0048, ENH-0020, ENH-0054, BUG-0022, BUG-0030, BUG-0017, BUG-0041, TASK-0061)
Outcome: partial (guide, runbook, CHANGELOG done; no release-notes file, per WORKING_AGREEMENT "Ship first, docs later": draft text is in the SM handoff instead)
Changed: docs/user-guide.md (mode picker + Match the clock, Fraction bakery 1-5, Today's goal, Leave a game, could-not-save, Got it focus, Large text), docs/README.md, docs/runbook.md (ENH-0011 rollback line, 0007 wording; CI shards already there from TASK-0061), CHANGELOG.md ([Unreleased] tidied + TASK-0061; [0.12.0] + BUG-0037/0029, TASK-0053/0058/0060).
Tests: none (docs only; paths-ignore skips CI). Facts checked against code on 12a2763 and v0.12.0 (6f29b22) tell-time schema.
New backlog items: none
Blockers / needs from human: none
Retro note: the v0.12.0 rollback claim for open Match-the-clock tabs needed the old Zod schema; item logs alone did not say.

## Handoff — qa-engineer — RC v0.13.0 (TASK-0061, BUG-0041, ENH-0048, ENH-0011, ENH-0054, ENH-0020, BUG-0017, BUG-0022, BUG-0030, BUG-0039, BUG-0040, BUG-0042)
Outcome: done. **Verdict GO** for v0.13.0 from `12a2763` (main is now `b9c754d`, docs-only on top: same code). All 12 items pass and are done.
Changed: `team/test-reports/2026-12-16-sprint-06-rc.md`, 12 item notes and statuses, new BUG-0043, BUG-0044, ENH-0056, this log.
Tests: lint, typecheck OK; vitest 1857/1857; scripts 83/83; full e2e on 3 projects (CI=1, CI fonts, --trace off): 847 passed, 32 skipped, 0 failed, 0 flaky (25 min). CI 49808086983 and Deploy staging 49808086964 green on 12a2763. QA probes 21/21: large-text/keyboard sweep of 105 rounds, could-not-save in 5 games nb/fr, daily goal across the Oslo day + DST, Got it focus.
Rollback: v0.12.0 runs over a DB with migration 0007 and the new data. Daily goal table ignored (route 404); stored Fraction bakery L5 shown as L3, round saves; Match the clock data readable; deleting a kid cascades the goal row. Rolling forward again reads it all back.
New backlog items: BUG-0043 (S4, Match the clock nb 'ettermiddagen' split / fr tag 4 px spill at 200 %), BUG-0044 (S3, pre-existing: a lost save answer + "Try again" stores the round twice), ENH-0056 (v2, focus "Try again" on the error screen). No S1/S2.
Blockers / needs from human: none. Release tag `v0.13.0` on `12a2763` or `b9c754d`.
Retro note: random-seed sweeps found the one 200 % split the fixed-seed e2e missed (its nb round had no afternoon time). Fixed seeds should cover every string variant, not only every question kind.

## Handoff — devops-engineer — release v0.13.0 (production verify + bookkeeping)
Outcome: done. Tag `v0.13.0` resolves to `42c27d7` (head of `release/v0.13.0`, on main). Deploy production run 50071293632 (tag push, 14:05-14:10 UTC) green.
Jobs: Release guard success (no own CI/staging run on `42c27d7`; used green ancestor `12a2763`, 2 commits back, ignore-list paths only); Deploy to production success (gate lint + unit 1857/1857; D1 migrations: applied 1, `0007_user_daily_goal.sql` ✅ at 14:08:31 UTC; Worker version `ecd46358-e975-4652-b3b3-e8d690ee4b40`; `PIN_PEPPER` kept; visibility `public`, no admin setup code); Smoke test production success, 11/11 passed incl. `/api/health` = `42c27d7`. Migrations ran inside the deploy job (no separate job).
Changed: CHANGELOG.md ([Unreleased] -> [0.13.0] - 2026-12-17 + release line, new empty [Unreleased]), docs/runbook.md (v0.13.0 row in Release history; 0007 note now says it is applied), this log.
Tests: none run locally (docs/team only); evidence is the workflow logs (prod host is blocked from the agent sandbox).
New backlog items: none
Blockers / needs from human: none
Retro note: the guard's green-ancestor rule let a docs-only release commit ship without a fresh CI run; the logs gave every fact the release row needs.

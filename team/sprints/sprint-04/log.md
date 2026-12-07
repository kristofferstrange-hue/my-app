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

## Handoff — developer — ENH-0043, ENH-0037
Outcome: done (both in-review, one branch)
Changed: feat/ENH-0043-kind-messages. ENH-0043: reward.capReachedNow (shared + db/rewards.ts), RewardNotice picks full/short/no cap text, rewards.json capFull/capShort en/nb/fr. ENH-0037: lastCounted in TellTimeData + MathData (no version bump), shared TooFastNote in components/game, apps.json result.tooFast en/nb/fr.
Math files touched (E's area, small and separate commit): src/apps/math/server.ts, client/App.tsx, server.test.ts, client/App.test.tsx. ENH-0039 branch edits other hunks of server.ts only. Also e2e/helpers/seed.ts (+rewardTodayXp). No CSS change.
Tests: npm test 1151 + 47 pass; lint, typecheck, build green; e2e rewards/tell-time/math on desktop+mobile 63/63, tablet (+french, i18n) 54/54. A first full run had 1 failure in the new rewards test that did not reproduce in 3 reruns (load timing, watch in CI).
New backlog items: none
Blockers / needs from human: none. New fr strings in sprint-03/french-check.md, section "Sprint 04" (TASK-0046).
Retro note: the tech-lead's precise technical notes (field names, where the decision lives) made this quick.


# Sprint 03 — tech-lead input for planning (2026-12-07)

Capacity 20 points (S=1, M=3, L=5). Acceptance criteria for every item are in its
"Tech-lead 2026-12-07" log note (`python3 scripts/backlog.py show <ID>`).
Note: `team/reports/sprint-input-2026-12-07.md` did not exist; I used the sprint 02 review's
"Input for sprint 3 planning" list.

## Recommended commitment (20 points)

| # | Item | Pts | Why |
|---|---|---|---|
| 1 | ENH-0008 Admin: edit, reset PIN, unlock, delete | 3 | Stakeholder's top admin need; also the prerequisite for any PIN_PEPPER rotation. |
| 2 | ENH-0018 Admin: each kid's games, last played, level | 1 | Stakeholder priority; read-only over data we already store. |
| 3 | ENH-0015 Math game slice 1: + and - within 20 | 5 | A second game for the kids, same XP/levels/Otto pattern as Tell the time. |
| 4 | ENH-0035 Reward track: stickers and medals for reward XP | 3 | Stakeholder priority; works for every game at platform level. |
| 5 | ENH-0036 French platform (UI, settings, DB) | 3 | Stakeholder priority; held from kids until 6 and 7 are done. |
| 6 | ENH-0041 Tell the time in French | 3 | Without it French has no game to practise in. |
| 7 | TASK-0046 French wording check (stakeholder or a French speaker) | 1 | No native speaker on the team; the quality gate before kids learn it. |
| 8 | BUG-0014 e2e seed timeouts / SQLITE_BUSY | 1 | Flaky seeded tests slow every merge; the math game adds more of them. |

## Stretch (in this order)
1. ENH-0030 Sounds and music (M, 3): stakeholder wish, ready, all dependencies done.
2. TASK-0045 Robust smoke job (S, 1): devops can do it in parallel; a red smoke blocks auto-release.
3. ENH-0037 "Too fast to count" line on the result screen (S, 1): small, explains 0 stars.
4. ENH-0040 Otto outfits on the reward track (M, 3): reward slice 2.
5. ENH-0038 Math slice 2: tables and division (M, 3).

Later: ENH-0039 (math within 100/1000), ENH-0017 (milestone badges, to join the reward catalogue).

**Alternative if the stakeholder prefers sounds now:** move ENH-0041 + TASK-0046 (4 pts) to
stretch and commit ENH-0030 (3) + ENH-0037 (1). ENH-0036 can still merge (French stays hidden).

## Main risks
- **Data loss in the French migration (ENH-0036).** Allowing 'fr' means rebuilding `users`;
  in D1 a plain `DROP TABLE users` cascades and deletes sessions, progress and results. The
  item prescribes a safe order, a row-count migration test, staging first, and a D1 Time Travel
  restore point before production. I review this migration line by line.
- **Migration number clash.** ENH-0036 takes `0003`, ENH-0035 takes `0004`; whoever merges
  second renumbers.
- **The French check needs a person outside the team** (TASK-0046). If no answer comes,
  French stays off production; that is a stakeholder choice the SM offers (ship as "beta" or wait).
- **Shared files.** Admin page/routes (ENH-0008 + ENH-0018: one developer, or 0018 first);
  tell-time result screen and server (ENH-0035, ENH-0037, ENH-0041); ENH-0015 moves tell-time's
  generic scoring/level rules into a shared module, so it should merge early and the others rebase.
- **ENH-0015 is the biggest item (L).** If it slips, ship levels 1-3 first and move 4-5 to ENH-0038.
- **Velocity.** Sprint 02 delivered 20 committed points plus about 7 unplanned items; 20 is full.

## Observation outside this refinement
v1 must-have #2 "request an account" (ENH-0006, ENH-0009) is still `ready`, not built
(no account-request routes or page on main). The SM may want to confirm with the stakeholder
whether it is still wanted, since the admin creates accounts directly today.

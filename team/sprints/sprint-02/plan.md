# Sprint 02 — plan

- **Goal:** Tell the time is complete for the kids: all five levels, a second game mode, points and levels, a friendly explanation when an answer is wrong, and Otto cheering them on. It also works well on phones.
- **Capacity:** 20 points (last velocity: 27, which includes stretch items; we keep 20).
- **Approved by human:** yes, 2026-11-28 ("sprint 2 is pre-approved"). The stakeholder is offline overnight.

## Committed
| ID | Title | Pts | Owner | Why now |
|---|---|---|---|---|
| ENH-0031 | Tell the time: levels 4–5 | 1 | developer | Finishes the clock levels |
| ENH-0013 | Explanation when an answer is wrong | 1 | developer | Biggest learning value |
| ENH-0012 | Points, streaks, level up | 3 | developer | Motivation |
| ENH-0032 | Adapts to the kid: 90% to level up, drop back when struggling, repeat missed times (stakeholder 2026-11-29) | 3 | developer | Kids struggle with progression |
| ENH-0022 | Otto as a reusable picture with moods | 3 | developer | Stakeholder picked Otto |
| ENH-0027 | Otto reacts in the game | 1 | developer | Depends on ENH-0022 |
| ENH-0028 | Otto greets on the sign-in and home pages | 1 | developer | Depends on ENH-0022 |
| BUG-0010 | Phone: language buttons overlap the game title | 1 | developer | Visible to the kids on phones |
| BUG-0006 | Large text: language buttons cover the heading | 1 | developer | Same layout area as BUG-0010 |
| BUG-0007 | Large text: admin and sign-in pages wider than the screen | 1 | developer | Phones |
| BUG-0009 | Ended session doesn't go back to sign in | 1 | developer | Kids get stuck |
| BUG-0004 | CI e2e flake on /setup redeem | 1 | developer | Keeps CI trustworthy |
| ENH-0026 | "New!" stays until the game has actually been played | 1 | developer | Small home-page polish |
| TASK-0038 | Native-speaker check of two nb wordings | 1 | tech-lead | Correct Norwegian for levels 4–5 |

Total: 20 points.

Build order and parallel batches:
1. Batch A runs in parallel because the files don't overlap.
   - **Tell the time track** (`src/apps/tell-time/**`): ENH-0031 → ENH-0013 → ENH-0032 → ENH-0012 (same level/XP code, so one developer, in sequence).
   - **Otto track** (`src/client/components/mascot/**`): ENH-0022, then ENH-0028.
   - **Layout and session track** (`src/client/styles.css`, shell and auth client): BUG-0010, BUG-0006, BUG-0007, BUG-0009, ENH-0026.
2. ENH-0027 (Otto in the game) comes after both ENH-0022 and ENH-0013 are merged.
3. BUG-0004 and TASK-0038 fit in whenever there's a gap.

## Stretch
| ID | Title | Pts |
|---|---|---|
| ENH-0011 | Match a digital time to the right clock (2nd mode; moved out for ENH-0032) | 3 |
| ENH-0030 | Sounds: music toggle, click sounds, a cheer and a "next time" sound (stakeholder idea) | 3 |
| ENH-0008 + TASK-0024 | Admin: edit or delete a user, and clean up e2e users | 3+1 |

## Risks & dependencies
- **Overnight run with no human present.** Production releases follow release policy B: automatic when QA gives a GO and there are no open S1 or S2 bugs. Nothing that needs credentials, money or the GitHub UI is in scope.
- **TASK-0028** (staging QA accounts as secrets) needs `.env` access, which is denied. Signed-in checks on staging therefore keep falling back to local runs. It is left out of this sprint.
- **ENH-0012 server XP** must stay a server-side recount. ENH-0024 (rate-limiting result submissions) is not in scope.
- **ENH-0030 audio** must be original or CC0, small, off by default and respect mute.
- **TASK-0038** has no native speaker on the team. The tech-lead checks the wording against Språkrådet usage and flags anything uncertain for the stakeholder.

## Decisions from the human
- 2026-11-28: Mascot is Otto.
- 2026-11-28: "Tell the time" levels 1–3 approved for production; released as v0.5.0.
- 2026-11-28: Sprint 2 pre-approved.
- 2026-11-29: Stakeholder: kids struggle with the progression → ENH-0032 (adaptive difficulty) added; ENH-0011 moved to stretch. Team designs the mechanism.
- 2026-12-02: Kids have played Tell the time on production → ENH-0010 done.
- 2026-12-02: Norwegian wording (TASK-0038): 3:16 'seksten over tre', 3:01 'ett minutt over tre', 3:07 'sju minutter over tre'.
- 2026-12-02: nb wording final rule (TASK-0038): 'minutter' for all non-five minutes; count from the nearest whole/half hour (1-14 over, 16-29 på halv, 31-44 over halv, 46-59 på). 3:16 = 'fjorten minutter på halv fire'.
- 2026-12-07: Stakeholder directive: ship first, docs later. Docs never block; no writer pass per item; no release-notes files (see WORKING_AGREEMENT).

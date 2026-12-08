# Sprint 04 — plan

- **Goal:** Kids can ask for their own account and a parent approves it; Otto gets outfits to unlock; kinder messages; math up to 100/1000.
- **Capacity:** 20 points (last velocity: 19 committed + 7 stretch)
- **Approved by human:** delegated ("make the right calls, don't ask") — SM approved 2026-12-08; plan shown to the human.

## Committed (19)
| ID | Title | Pts | Batch |
|---|---|---|---|
| ENH-0006 | Kid asks for an account | 3 | 1A |
| ENH-0009 | Admin approves/rejects requests | 3 | 1A (after 0006) |
| ENH-0043 | Kind "today's reward XP is full" message | 1 | 1C |
| ENH-0037 | "Too fast to count" line on the result screen | 1 | 1C |
| BUG-0019 | Rewards page word breaks at 320 px | 1 | 1D |
| BUG-0021 | Sound toggle / home word breaks at 320 px | 1 | 1D |
| TASK-0050 | Flaky layout.spec:156 | 1 | 1D |
| ENH-0039 | Math within 100 and 1000 | 3 | 1E |
| ENH-0040 | Otto outfits on the reward track (migration 0006) | 5 | 2 (after C, D) |

## Stretch
ENH-0023 (give-to-child card, after ENH-0009), ENH-0024 (result flood limit). Carry-over: TASK-0046 (French check by the contact, after release).

## Risks
See `tech-lead-input.md`. Production still v0.7.0; v0.10.0 (234e284) should be tagged by the human before any sprint-04 release.

## Decisions from the human
- 2026-12-07: account requests wanted; admin approves before sign-in.
- 2026-12-08: stakeholder: "blow me away with more learning games you come up with yourselves; don't ask, just solve it." SM filed ENH-0044 (fractions), ENH-0045 (countries/capitals/flags), ENH-0046 (patterns). Pattern hunt goes into sprint 04 as stretch if refined small enough; the rest lead sprint 05.

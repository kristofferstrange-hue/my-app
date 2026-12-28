# Sprint 08 — log

## Handoff — tech-lead — refinement of 14 items (BUG-0045, ENH-0062, ENH-0017, ENH-0019, ENH-0061, ENH-0023, ENH-0059, ENH-0060, BUG-0047, BUG-0048, TASK-0065, TASK-0064; stretch ENH-0033, BUG-0046)
Outcome: done. All 14 are `ready`; batches, ports, file ownership and merge order are in `tech-lead-input.md`.
Changed: main 4d9e2f1 (team/ and docs/ only): 14 items, tech-lead-input.md, ADR-0007 (game texts load with the game); this entry.
Estimates: BUG-0045 S -> M (masking empties the job output the smoke job gets its address from). Committed is 24 points instead of 22; the rest unchanged.
Order: BUG-0045 before any other code merge. ENH-0061 before ENH-0019 and ENH-0062. Migration 0010 belongs to ENH-0017.
Dependabot: take 11, 5, 9 and part of 8; postpone 3, 6, 7 and vite-plugin 2. No PR merged or closed.
Tests: none run (no code changed). A throwaway prototype of the Robot route generator made 200 solvable puzzles on each of 5 levels.
New backlog items: none. TASK-0065 will propose items for vite-plugin 2 and vitest 5.
Blockers / needs from human: none blocking. Decision: delete about 200 old deploy runs that show the app's address (recommended after v0.15.0), or leave them.
Retro note: Reading how each job passes the address on, not only where it is printed, showed that masking alone would have broken the smoke test.

## Handoff — developer (dev E) — TASK-0064
Outcome: done, in review.
Changed: branch `chore/TASK-0064-rate-limit-table`, docs/architecture.md section 2: rows added for `d:`, `r:`, `q:` and `f:`. The table now has all 8 keys in rate-limit.ts, each number checked against its policy and the route that counts it. The runbook already agrees, so it is unchanged. No CHANGELOG line (nothing users notice).
Tests: none needed (docs only).
New backlog items: none filed. Proposed bug: redeeming a recovery code clears only the `u:` lock (`src/worker/db/setupCodes.ts`), not the daily `d:` lock, so a grown-up locked for the day who gets a new PIN with a recovery code would still be refused at the next sign-in for up to 24 h. Found by reading the code, not reproduced.
Blockers / needs from human: none.
Retro note: Checking each number at the place it is counted, not only in the policy list, turned up the recovery-code gap.

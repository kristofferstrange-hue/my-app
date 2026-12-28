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

## Handoff — developer (dev C) — ENH-0059
Outcome: done, in-review. Branch `fix/ENH-0059-digital-size` from main 79e67c5.
Changed: `.tt-digital` in `tell-time.css` (`min(3.5rem, 18vw)`, was 1.125rem), `e2e/tell-time.spec.ts`, CHANGELOG.
Tests: lint, typecheck and build green; vitest 2104/2104, scripts 83/83; e2e tell-time + layout + language 219/219 on desktop, mobile and tablet, incl. 320 px / 200 % in en, nb, fr on all levels (font size, one line, inside the box).
Note: with the default 5 s limit, the Fraction bakery test "every level: 10 different valid questions" timed out in both full vitest runs on the shared, busy machine. It passes alone (3.7 s), and the 2104/2104 run used `--testTimeout=30000` on the command line. Nothing in the repo changed for this.
New backlog items: none.
Blockers / needs from human: none.
Retro note: Property tests over many seeds sit close to the 5 s limit; four agents on 4 cores push them over it.

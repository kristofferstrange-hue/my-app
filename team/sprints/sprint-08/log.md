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

## Handoff — developer (dev E) — BUG-0047
Outcome: done, in review.
Changed: branch `fix/BUG-0047-slip-line`: fraction-bakery.css (`.fb-why__mistake` is `min(1.125rem, 9vw)`), e2e/fraction-bakery.spec.ts, CHANGELOG.
Cause of the missed e2e: not `wrongChoice()`, as the item guessed. The seed picker matched "1/100" with `endsWith` and chose 41/100, which has no slip. It now matches exactly and asserts the slip line; a new test covers every plural slip, both ways, in 3 languages. With main's CSS both fail in en and nb ("hundredths:", "hundredeler:" split); fr passed there too.
Tests: lint, typecheck, build, scripts 83/83 OK. E2e fraction-bakery + game-p-rules + layout, 3 projects: 78 passed, 24 skipped (tests that run in one project only), 0 failed, 0 flaky. Vitest 2104/2104 only with `--testTimeout=60000`: with the default 5 s, two property tests (fractions, patterns) timed out on the loaded machine (load 12-20), and the fractions one did so in all 3 runs. No logic changed; CI should confirm at the default timeout.
New backlog items: none.
Blockers / needs from human: none.
Retro note: A fixed-seed case should assert the exact question it is there for; this one silently tested another fraction.

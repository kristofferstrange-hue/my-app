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

## Handoff — developer (dev C) — ENH-0019
Outcome: done, in-review. Branch `feat/ENH-0019-set-clock`, started from `fix/ENH-0059-digital-size` (9e61967), so ENH-0059 merges first; then rebase on ENH-0061.
Changed: new `logic/set.ts`, `client/SetClock.tsx`, `client/FeedbackIcon.tsx` (moved out of `App.tsx`); `App.tsx`, `AnalogClock.tsx`, CSS, `server.ts` (`set-clock` mode), texts en/nb/fr, French check, runbook Roll back line, CHANGELOG.
Tests: lint, typecheck and build green; vitest 2127/2127 (with `--testTimeout=30000` on the command line, busy machine), scripts 83/83; e2e tell-time + layout + language 249/249 on desktop, mobile and tablet: a keyboard-only round with axe, mouse drag, finger drag, a swipe beside the hands scrolls, 320 px / 200 % on all levels in en, nb, fr.
Merge with ENH-0061: `manifest.ts`, title/description lines and the i18n setup line are untouched. The new client tests use the existing `render()` in `App.test.tsx`, so they follow ENH-0061's setup.
Changed existing tests: `server.test.ts` used `set-clock` as its unknown mode (now `draw-clock`); the picker tests expect 3 modes.
For review: the hands always jump, also without reduced motion. Finger dragging is tested in Chromium only, not on a real iPhone or iPad.
New backlog items: none filed. Proposal: hold a minute button to repeat; on level 5 a time can take 30 presses without dragging.
Blockers / needs from human: none.
Retro note: The finger-drag e2e found that `touch-action` does nothing on an invisible SVG line in Chromium; a mouse test alone would have passed.

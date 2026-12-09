# Sprint 05 — log

## Handoff — tech-lead — ENH-0053, BUG-0037, BUG-0029, TASK-0053, ENH-0047, ENH-0044, ENH-0050
Outcome: done
Changed: merged claude/adoring-heisenberg-w3t7s9 (e1f7d4d) into main; items refined/re-checked; team/sprints/sprint-05/tech-lead-input.md
Tests: none run (team/ files only)
New backlog items: none
Blockers / needs from human: none
Retro note: v0.11.0/v0.11.1 were tagged on team-only commits; caught that paths-ignore alone would have blocked the release guard.

## Handoff — developer — BUG-0037, BUG-0029
Outcome: done
Changed: branch fix/BUG-0037-world-trip-wrap; src/apps/world-trip/client/world-trip.css (2x2 grid, anywhere -> break-word + min-width:0/minmax(0,1fr), container-query font caps in narrow name boxes, narrower button side padding), e2e/world-trip.spec.ts (fixed-seed 320/200 suite per level x kind in en/nb/fr incl. result screen; tablet 820 / desktop 1280 2x2 + whole-words suite; local expectButtonsFit with TODO for ENH-0053 helper)
Tests: lint, typecheck green; unit 1394 + scripts 47 pass; build ok; e2e (CI=1, CI fonts, 3 projects) world-trip + layout + language + a11y 123 passed / 3 skipped (wide suite skips on mobile by design); math + pattern-hunt + tell-time 141 passed. New tests fail on the old CSS.
New backlog items: none (suggested below, not filed: only SM/TL file in sprint 05)
Blockers / needs from human: none. Suggest a bug: shared Otto line (.game-mascot__line, src/client/components/mascot/mascot.css) splits words at 320/200 ("Nouvea|u pays" in fr World trip), outside this item's files.
Retro note: probing word em-widths in CI fonts first turned "make it fit" into one rule (font cap = box / longest word).

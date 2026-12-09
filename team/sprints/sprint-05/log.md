# Sprint 05 — log

## Handoff — tech-lead — ENH-0053, BUG-0037, BUG-0029, TASK-0053, ENH-0047, ENH-0044, ENH-0050
Outcome: done
Changed: merged claude/adoring-heisenberg-w3t7s9 (e1f7d4d) into main; items refined/re-checked; team/sprints/sprint-05/tech-lead-input.md
Tests: none run (team/ files only)
New backlog items: none
Blockers / needs from human: none
Retro note: v0.11.0/v0.11.1 were tagged on team-only commits; caught that paths-ignore alone would have blocked the release guard.

## Handoff — developer — ENH-0053
Outcome: done
Changed: feat/ENH-0053-back-to-menu — AppHost.tsx (+test), apps/types.ts (setRoundInProgress), components/game/BackToMenu.tsx (+test, game.css, index.ts), apps.json en/nb/fr, one useEffect in 4 games (+App tests), demo-counter fixture, e2e/back-to-menu.spec.ts, new e2e/helpers/layout.ts (expectButtonsFit), sprint-03/french-check.md, CHANGELOG
Tests: lint, typecheck, build green; unit 1416/1416 + scripts 47/47; e2e 3 projects CI fonts 631 passed, 11 skipped, 0 failed (new spec 78/78)
New backlog items: none
Blockers / needs from human: none
Retro note: UA max-width of a modal dialog (100% - 2em) ate 64 px at 200% text; the 320/200 whole-words check caught it at once.

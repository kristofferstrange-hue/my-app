# Sprint 05 — log

## Handoff — tech-lead — ENH-0053, BUG-0037, BUG-0029, TASK-0053, ENH-0047, ENH-0044, ENH-0050
Outcome: done
Changed: merged claude/adoring-heisenberg-w3t7s9 (e1f7d4d) into main; items refined/re-checked; team/sprints/sprint-05/tech-lead-input.md
Tests: none run (team/ files only)
New backlog items: none
Blockers / needs from human: none
Retro note: v0.11.0/v0.11.1 were tagged on team-only commits; caught that paths-ignore alone would have blocked the release guard.

## Handoff — developer — ENH-0047
Outcome: done
Changed: branch feat/ENH-0047-pattern-hunt-detective — src/apps/pattern-hunt/** (logic/patterns.ts, logic/explain.ts, server.ts, manifest.ts, client/App.tsx, client/pattern-hunt.css, i18n en/nb/fr, tests), e2e/pattern-hunt.spec.ts, team/sprints/sprint-03/french-check.md (14 new fr rows), team/backlog/ENH-0047.md
Tests: lint + prettier OK; typecheck OK; unit 92 files / 1425+ tests pass (pattern-hunt 127), scripts 47 pass; build OK; e2e (CI mode, CI fonts, --trace off, port 4313) pattern-hunt 72/72, layout + language + a11y 102/102 on desktop/mobile/tablet
New backlog items: none
Blockers / needs from human: none. Native French check for the new rows (fill "en contour", "cases" in the row labels). Switch to expectButtonsFit after ENH-0053 merges (TODO in the spec); App.tsx will have a small conflict with ENH-0053's setRoundInProgress effect.
Retro note: the fixed-seed seedFor/openSeeded helpers made the 3 langs x (shape2 + 9 gap kinds) x wrong/right matrix cheap to write; widening `c` for shape2 kept the "one index" design from the item.

# Sprint 06 — log

## Handoff — tech-lead — refinement (TASK-0061, ENH-0048, ENH-0011, ENH-0020, BUG-0041, BUG-0040, BUG-0022, BUG-0030, ENH-0054, BUG-0039)
Outcome: done
Changed: main fast-forwarded to 853eda8 (sprint-06 plan) + refinement commit: 10 backlog items, `team/sprints/sprint-06/tech-lead-input.md`, this log.
Tests: none (team/ files only; paths-ignore skips CI).
New backlog items: none
Blockers / needs from human: none. Risk for SM: staging has 0 admins; devops must bootstrap a staging admin + test kid before QA.
Retro note: Re-refining old items (ENH-0011) against current main caught missing fr, rollback and setRoundInProgress gaps.

## Handoff — developer — BUG-0039
Outcome: done
Changed: branch `fix/BUG-0039-compare-dup` (server.ts, logic/fractions.ts exports `roundKey`, server.test.ts, CHANGELOG).
Tests: new server tests red before the fix, green after; lint, typecheck, unit (1634) and build green on the ENH-0048 branch that contains it. E2E: see ENH-0048.
New backlog items: none
Blockers / needs from human: none
Retro note: The client already had the right key; exporting it was the whole fix.

## Handoff — developer — ENH-0048
Outcome: done
Changed: branch `feat/ENH-0048-equal-fractions` (built on `fix/BUG-0039-compare-dup`): src/apps/fraction-bakery/** (logic, server, App, Pictures, css, en/nb/fr), e2e/fraction-bakery.spec.ts, CHANGELOG, fr rows in sprint-03/french-check.md.
Tests: lint, typecheck, build green; unit 1634/1634 + scripts 82/82; e2e fraction-bakery, back-to-menu, layout, language, a11y on 3 projects with CI fonts: 171 passed, 18 skipped (one-project viewport tests).
New backlog items: none
Blockers / needs from human: none. For tech-lead: blank is 'n'|'d'|'pic' (pic = picture choice); French "parts colorées" kept as in the item, the rest of the game says "coloriées" (flagged in french-check).
Retro note: Screenshots at 320/200% caught bars squeezed by the fraction column that the size checks did not.

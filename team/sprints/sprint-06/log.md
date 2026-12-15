# Sprint 06 — log

## Handoff — tech-lead — refinement (TASK-0061, ENH-0048, ENH-0011, ENH-0020, BUG-0041, BUG-0040, BUG-0022, BUG-0030, ENH-0054, BUG-0039)
Outcome: done
Changed: main fast-forwarded to 853eda8 (sprint-06 plan) + refinement commit: 10 backlog items, `team/sprints/sprint-06/tech-lead-input.md`, this log.
Tests: none (team/ files only; paths-ignore skips CI).
New backlog items: none
Blockers / needs from human: none. Risk for SM: staging has 0 admins; devops must bootstrap a staging admin + test kid before QA.
Retro note: Re-refining old items (ENH-0011) against current main caught missing fr, rollback and setRoundInProgress gaps.

## Handoff — developer — ENH-0011
Outcome: done (in-review)
Changed: branch `feat/ENH-0011-match-clock`; src/apps/tell-time/** (logic/digital.ts, logic/match.ts, roundTimes split in questions.ts, server mode field, App picker + match screen, AnalogClock decorative mode, css, en/nb/fr), e2e/tell-time.spec.ts; plus one picker tap in e2e/back-to-menu, french, sounds specs (no assertion changed); CHANGELOG; sprint-03/french-check.md.
Tests: lint, typecheck, build green; unit 1739/1739 + scripts 82/82; e2e tell-time, back-to-menu, layout, language, a11y, french, sounds on 3 projects with CI fonts: 243 passed, 0 failed, 0 flaky.
New backlog items: none filed (proposed below)
Blockers / needs from human: none
Proposed items (for SM/TL to file): (1) bug S4, tell-time: fr 0-star result line "Bel entraînement ! On recommence ?" sticks out at 320 px / 200% (mobile text autosizing boosts it to 36 px; pre-existing, Read the clock too). (2) bug S4, mascot: Otto's game bubble splits "Nesten!" / "sammen." mid-word at 320/200 (shared GameMascot, seen in screenshots).
Retro note: the picker changed the entry of 4 other specs; a shared "open game" e2e helper would have kept that to one line.

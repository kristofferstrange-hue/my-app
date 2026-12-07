# Sprint 04 — log

## Handoff — tech-lead — refinement (ENH-0006, ENH-0009, ENH-0040, ENH-0043, ENH-0037, BUG-0019, BUG-0021, ENH-0039, ENH-0024, ENH-0023, TASK-0050)
Outcome: done
Changed: branch chore/sprint-04-refinement; the 11 items above are refined and `ready` (via backlog.py); team/sprints/sprint-04/tech-lead-input.md
Re-estimates: ENH-0040 M → L; ENH-0006/0009 value 4 → 5; ENH-0024 value 3 → 2
Recommended: committed 19 = ENH-0006, ENH-0009, ENH-0040, ENH-0043, ENH-0037, ENH-0039, BUG-0019, BUG-0021, TASK-0050; stretch ENH-0023, ENH-0024
Migrations: 0006 (ENH-0040, additive column); no migration for account requests (table and DB layer already on main)
Tests: none run (refinement only)
New backlog items: none
Blockers / needs from human: please tag v0.10.0 at 234e284 before the sprint-04 release, so the database updates go out one release at a time.
Retro note: account-request DB layer and the rate-limit key built in sprint 01 make ENH-0006/0009 smaller than they look.

## Handoff — developer — BUG-0019, BUG-0021, TASK-0050
Outcome: done
Changed: branch fix/BUG-0019-word-breaks; rewards.css, sound.css, home.css, language.css, e2e/layout.spec.ts, CHANGELOG.md
Fix: overflow-wrap anywhere -> break-word (+ min-width:0/max-width where needed); sound switch wraps state under name; picker option stacks when narrow; app-card description drops hyphens:auto; rewards h1 min size capped at 16vw
Tests: lint, typecheck, unit 1129 + scripts 47 pass, build ok; CI fonts: layout+language x 3 projects 90/90; layout desktop --repeat-each=20 0 failed/0 flaky; new whole-word assertion fails on old CSS (verified)
TASK-0050: wait for Settings h1 by name, boxOf() polls boundingBox; Settings link opened by keyboard (mobile tap sometimes hit an app card, pre-existing)
New backlog items: none (proposed: shared .button/.language-switcher/login in styles.css, mascot.css, admin.css still use anywhere)
Blockers / needs from human: none
Retro note: a probe with a broad selector found the real offenders fast; long words (fr "récompenses") still break where they cannot fit.

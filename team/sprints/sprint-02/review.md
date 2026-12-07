# Sprint 02 — review

- **Goal met:** yes. "Tell the time" is complete for the kids:
  - all five levels, with levels that adapt to each kid and tricky times that come back
  - points, streak bonus and stars
  - an explanation after a wrong answer
  - Otto greeting, cheering and helping
  - the stakeholder's Norwegian wording
  - layouts that work on phones
- **Not met in scope:** the second game mode (ENH-0011). The stakeholder's adaptive-difficulty request (ENH-0032) replaced it.
- **Velocity:** 20 of 20 committed points. On top of that came unplanned work: BUG-0012 (phone clock), BUG-0015 and BUG-0016 (build-tool security advisories), BUG-0011, TASK-0019, TASK-0040 and TASK-0043.
- **Production:**
  - https://skillquest.eikeli.workers.dev — v0.6.0 (2026-12-02), then v0.7.0 (1e2a391, 2026-12-04). Smoke test 11/11.
  - The CI smoke job timed out on a slow apt mirror; tracked in TASK-0045.
- **Test report:** `team/test-reports/2026-12-03-sprint-02-regression.md`. GO, 0 open S1/S2.

## Done
ENH-0031, ENH-0013, ENH-0012, ENH-0032, ENH-0022, ENH-0027, ENH-0028, BUG-0010, BUG-0006, BUG-0007,
BUG-0009, BUG-0004, ENH-0026, TASK-0038, plus BUG-0011, BUG-0012, BUG-0015, BUG-0016, TASK-0019,
TASK-0040, TASK-0043. ENH-0010 (Tell the time) was closed after the kids played it on production.

## Not done (back to backlog)
- Stretch items not started: ENH-0011 (match mode), ENH-0030 (sounds), ENH-0008 + TASK-0024 (admin edit/delete).

## Quality
Open bugs S1/S2/S3/S4: 0/0/2/4.
- S3: BUG-0013 (nb overflow at 320 px with 200% text), BUG-0014 (tell-time e2e seed timeout or SQLITE_BUSY).
- S4: BUG-0003, BUG-0005, BUG-0008, BUG-0017.

## Input for sprint 3 planning (stakeholder priorities)
- ENH-0008: admin can reset a PIN, edit and delete accounts (value 5).
- ENH-0018: admin can see each kid's games, when they last played and their level (value 5).
- ENH-0035: XP unlocks rewards (stakeholder).
- ENH-0036: French as a third language (stakeholder).
- ENH-0030: sounds and music (stakeholder).
- ENH-0037: explain 0 XP for fast taps.
- BUG-0014: e2e stability.
- TASK-0045: robust smoke job.
- A new game, such as ENH-0015 (mental arithmetic). The stakeholder wants working apps out faster.

## Decisions from the stakeholder this sprint
See `plan.md` → "Decisions from the human". The latest is 2026-12-07: ship first, docs later. Permission prompts were also turned off; agents work without approvals.

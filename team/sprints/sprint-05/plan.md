# Sprint 05 — plan

**Goal:** Kids can leave any game safely via a "Back to menu" button, and get a brand-new Fraction bakery game plus Europe flags in World trip.

Capacity: ~20 points (sprint 04 delivered 9 committed + 2 stretch games + follow-ups).

## Committed
| ID | Title | Why |
|---|---|---|
| ENH-0053 | Back to menu button with "Are you sure?" in every game | Human request (2026-12-09), top priority; shared component for all games |
| ENH-0044 | Fraction bakery (base game) | Human: "more learning games"; value 5 |
| ENH-0050 | World trip: recognise the flags of Europe | Next World trip slice, value 4 |
| BUG-0037 + BUG-0029 | World trip answers 3+1 / mid-word names | Visible on tablets/desktop at normal text size |
| ENH-0047 | Pattern hunt: detective level | Small, extends a fresh game |
| TASK-0053 | CI paths-ignore for docs/team-only pushes | Saves the human's GitHub Actions budget |

## Stretch
ENH-0048 (Fraction bakery: equal fractions), ENH-0020 (daily goal and streak), ENH-0023 (give-to-child card).

## Not taken (and why)
Many 1-point chores ranked high by `backlog.py plan` (TASK-0011/0012/0014/…): low user value; picked up only when a developer is idle. ENH-0051/0052 (world, map): wait for ENH-0050 to settle.

## Risks
- Rate limits / CI budget: one push per merge, bookkeeping folded in.
- New games must ship with fixed-seed 320/200 tests for every question kind (working agreement, retro 04).

## Decision log
- 2026-12-09: Human standing instruction "don't ask me, just get it done" and "more learning games" — plan approved under that delegation. ENH-0053 filed by human and placed first.

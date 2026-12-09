# Sprint 05 — tech-lead input (refinement 2026-12-09)

Base: main 3373cb9 + the sprint-05 planning merge. All items below are `ready`, sprint 5, with
Given/When/Then in the item (`backlog.py show <ID>`). Every new string needs en, nb and fr.

## Scope and points

| ID | Title (short) | Eff | Pts |
|---|---|---|---|
| ENH-0053 | Back to menu + "Leave this round?" in every game | M | 3 |
| BUG-0037 + BUG-0029 | World trip 2 x 2 answers, whole words (one branch) | S+S | 2 |
| TASK-0053 | CI paths-ignore for team/docs/md + release guard fallback | M | 3 |
| ENH-0047 | Pattern hunt detective level | S | 1 |
| ENH-0044 | Fraction bakery (base game) | L | 5 |
| ENH-0050 | World trip flags of Europe | L | 5 |

Total 19 (capacity ~20). TASK-0053 re-estimated S -> M (guard change, see below).

## Key decisions in refinement
- **ENH-0053 seam.** The button lives in `AppHost` (one place, future games get it free). Games only
  call a new prop `setRoundInProgress(active)` from one `useEffect`: true after the first answer
  until the round is sent (incl. the "could not save" screen), false otherwise. Native
  `<dialog>`/`showModal()` like `AdminDialog`. An abandoned round saves nothing: every game sends
  the round once after question 10, so leaving sends no request.
- **ENH-0053 also creates `e2e/helpers/layout.ts` (`expectButtonsFit`)**, lifted from
  `pattern-hunt.spec.ts`, so the new games and fixes share one button check.
- **TASK-0053 and the release guard.** v0.11.0 and v0.11.1 were both tagged on team/-only commits.
  With paths-ignore those commits get no CI and no staging run, and today's guard would refuse
  them. The guard now (a) also requires green `ci.yml`, and (b) for a team/docs-only tagged commit
  accepts the nearest main ancestor with green CI + staging if only ignored paths changed since.
  Ignore list: `team/**`, `docs/**`, `.claude/**`, `**/*.md`, kept in one script with a test that
  compares it to the workflow YAML. Devops owns it, runbook paragraph in the same change.

## Batches, file ownership, branches

**Batch 1 (in parallel, start now):**
| Branch | Item | Owns (only these) |
|---|---|---|
| `feat/ENH-0053-back-to-menu` | ENH-0053 | `src/client/pages/AppHost.tsx` (+test), `src/apps/types.ts`, `src/client/components/game/` (new `BackToMenu*`, `index.ts`, `game.css`), `src/client/i18n/{en,nb,fr}/apps.json`, the one `useEffect` in each of the 4 `src/apps/*/client/App.tsx` (+ their App tests), `src/apps/__fixtures__/`, new `e2e/back-to-menu.spec.ts`, new `e2e/helpers/layout.ts`, `team/sprints/sprint-03/french-check.md` |
| `fix/BUG-0037-world-trip-wrap` | BUG-0037 + BUG-0029 | `src/apps/world-trip/client/world-trip.css`, `e2e/world-trip.spec.ts` |
| `chore/TASK-0053-ci-paths-ignore` | TASK-0053 (devops) | `.github/workflows/ci.yml`, `deploy-staging.yml`, `deploy-production.yml`, new `.github/scripts/ci-paths.mjs`, `.github/scripts/release-guard.mjs`, new `scripts/release-guard.test.mjs`, `docs/runbook.md` |

**Merge order:** ENH-0053 first, then BUG-0037/0029, then TASK-0053 (TASK-0053 touches no app
code, so it can go any time; push the workflow change on its own so its first CI run is clear).

**Batch 2 (start when ENH-0053 is on main; ENH-0050 also needs BUG-0037 on main):**
| Branch | Item | Owns (only these) |
|---|---|---|
| `feat/ENH-0044-fraction-bakery` | ENH-0044 | new `src/apps/fraction-bakery/**`, its line in `src/apps/registry.ts`, new `e2e/fraction-bakery.spec.ts`, the home-card lines in `e2e/language.spec.ts` / `e2e/layout.spec.ts` |
| `feat/ENH-0050-world-trip-flags` | ENH-0050 | `src/apps/world-trip/**` (new `data/flags.ts`, `client/Flag.tsx`, `client/flag.css`; App, logic, server, i18n), `e2e/world-trip.spec.ts` |
| `feat/ENH-0047-pattern-hunt-detective` | ENH-0047 | `src/apps/pattern-hunt/**`, `e2e/pattern-hunt.spec.ts` (switch to `expectButtonsFit`) |

ENH-0047 can start in batch 1 if a developer is free: it then rebases over ENH-0053's one-line
change in `pattern-hunt/client/App.tsx` (trivial conflict) and keeps its local spill check until
the helper is on main.

Nobody but ENH-0053 edits `AppHost.tsx`, `src/apps/types.ts` or `apps.json`. Nobody but
ENH-0044 edits `registry.ts`. Only the Scrum Master or tech-lead files backlog items.

**Ports (parallel e2e):** ENH-0053 `E2E_PORT=4311`, BUG-0037 `4312`, TASK-0053 `4313`,
ENH-0044 `4321`, ENH-0050 `4322`, ENH-0047 `4323`; `CLOUDFLARE_DEV_REGISTRY_PATH` = a folder in
the agent's own scratchpad.

## Risks
- ENH-0050 is the largest item (45 flags, ~18 emblems, 15 KB gzip budget). If it runs late,
  split it: ship the countries with plain-layout flags first and file the emblem flags as a
  follow-up, rather than slip the sprint.
- Every new layout must pass the fixed-seed 320/200 suite (retro 04); budget the e2e time.

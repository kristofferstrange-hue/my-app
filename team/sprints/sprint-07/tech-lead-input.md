# Sprint 07 — tech-lead input (refinement 2026-12-17)

Base: main 701851e (v0.13.0 live; sprint-06 review and retro). All items below are `ready`
with Given/When/Then in the item (`backlog.py show <ID>`). Sprint field left unset for the
Scrum Master. Every new string: en, nb, fr.

## Capacity
Sprint 06 velocity: 12 done items = 2 L (ENH-0011, ENH-0020) + 1 M (ENH-0048) + 9 S = **22**.
Capacity **22**. Committed **20**: two migrations in one sprint and a cross-cutting L (ENH-0057
touches five pages) leave 2 points of slack. ENH-0049 is the first item to pull in.

## Committed (20)
| ID | Title (short) | Eff | Pts |
|---|---|---|---|
| ENH-0057 | "Tell us" bug/idea report from any signed-in page -> admin page | L | 5 (was M) |
| ENH-0058 | NEW game Measuring lab: length, mass, volume, decimals, compare, time | L | 5 |
| BUG-0044 | Round saved twice when the reply is lost (idempotency key) | M | 3 (was S) |
| BUG-0043 | Match the clock 320/200: nb "ettermiddagen" split, fr tag overflow | S | 1 |
| ENH-0056 | Focus on "Try again" on the could-not-save screen, all games | S | 1 |
| ENH-0055 | `.hello p` no longer overrides game `p` rules (`:where`) | S | 1 |
| TASK-0035 | Admin authz matrix from the real route list (covers the new report routes) | S | 1 |
| TASK-0012 | Hourly uptime check of production `/api/health` | S | 1 |
| TASK-0026 | `engines.node >= 22.22.0` | S | 1 |
| TASK-0054 | Docs catch-up: README, user guide, admin guide (misleading the parent) | S | 1 |

## Stretch (4)
| ID | Title | Eff | Pts |
|---|---|---|---|
| ENH-0049 | Fraction bakery levels 6-7: percent and decimals (100-square bar) | M | 3 |
| ENH-0024 | Rate-limit game result posts per user | S | 1 |

## Decisions
- **ENH-0057 (in-app report):** signed-in users only (kids and admin); signed-out pages stay
  form-free to avoid spam. A "Tell us" button at the bottom of home, every game, My rewards,
  settings and admin opens a dialog (bug / idea + one text box, 1-500 chars); a round in progress
  is kept. Auto-attached and shown to the kid: path, game id, language, version, screen size,
  text size. Server adds user id + time; no user agent or IP. Storage: new D1 table (migration
  **0009**), ON DELETE CASCADE. Limits: 5 per user per hour (`f:<userId>` in the existing
  rate-limit counters) and at most 200 open reports. Admin page "Reports (n)" section first,
  with "Done" (delete) and "Copy all" (plain text the parent pastes to the Scrum Master). No
  e-mail or third-party service. Kid text never goes to logs, summaries or error bodies (public repo).
- **BUG-0044:** the host (`AppHost.submitResult`) owns an `Idempotency-Key` header (UUID per
  submission, reused only when the same body is resent after a failure), so no game changes.
  Migration **0008**: nullable `app_results.round_key` + partial unique index
  `(user_id, round_key)`. Replays answer 200 with the current state; constraint races go the
  same path. Requests without a key (old open tabs) behave as today.
- **New game = Measuring lab (ENH-0058)**, not ENH-0052 (Europe map: L with art and 320 px
  tap-target risk) and not a grammar game (three separate grammars = 3x content; revisit later).
  Measurement is core curriculum at 10-14, language-light and fits the 4-button shell. Whole base
  units (mm, g, ml, s) on the server, no floats; locale decimal comma; own plural unit names
  (Intl has no decilitre). No migration.
- **TASK-0012:** the production URL comes from the existing read-only `cf-deploy.mjs url`
  step with repo secrets and is masked in the log. No repo variable, so the human does nothing.
- **ENH-0055:** `:where(.hello) p` instead of re-scoping pages.
- **No ADR this sprint:** both new tables follow ADR-0001/0005 patterns. The idempotency header
  is documented in the `apps.ts` header comment.
- **No new npm dependencies.** `package.json` belongs to TASK-0026 only.
- **French strings:** each branch appends its own section to
  `team/sprints/sprint-03/french-check.md`; the tech-lead resolves that conflict at merge, as
  with CHANGELOG.md.

## Batches, file ownership, branches, ports
`E2E_PORT` as below; `CLOUDFLARE_DEV_REGISTRY_PATH` = a folder in the agent's own scratchpad.
Every agent branches from current main in its own worktree and removes it after handoff.

**Batch 1 (in parallel, start now):**
| Branch | Item | Owner | Port | Owns (only these) |
|---|---|---|---|---|
| `fix/BUG-0044-round-key`, then `chore/TASK-0035-admin-authz-matrix` | BUG-0044, then TASK-0035 | dev A | 4511 | BUG-0044: new `migrations/0008_app_results_round_key.sql` + `src/worker/db/migration-0008.test.ts`, `src/worker/routes/apps.ts` (+tests), `src/worker/db/progress.ts` (+test), the `submitResult` callback in `src/client/pages/AppHost.tsx` (+`AppHost.test.tsx`), new `e2e/save-retry.spec.ts`. TASK-0035: new `src/worker/routes/admin-authz.test.ts` only; rebase onto main after ENH-0057 merges so its routes are covered |
| `feat/ENH-0057-tell-us` | ENH-0057 | dev B | 4512 | new `migrations/0009_feedback_reports.sql` + migration test, new `src/shared/reports.ts`, new `src/worker/routes/{reports,admin-reports}.ts`, new `src/worker/db/reports.ts` (+tests), `REPORT_POLICY` in `src/worker/auth/rate-limit.ts`, route mounting in `src/worker/app.ts`, new `src/client/components/report/**`, new `src/client/components/admin/Reports.tsx`, `src/client/pages/AdminPage.tsx` (+test), ONE placement line each in `HomePage.tsx`, `RewardsPage.tsx`, `SettingsPage.tsx`, `AppHost.tsx` (render only, not `submitResult`), `src/client/api.ts` (report helpers), new `src/client/i18n/{en,nb,fr}/report.json`, `admin.json` (en/nb/fr), `src/client/i18n/resources.ts` (namespace), new `e2e/report.spec.ts`, report lines in `e2e/language.spec.ts` / `e2e/layout.spec.ts` |
| `feat/ENH-0058-measure-lab` | ENH-0058 | dev C | 4513 | new `src/apps/measure-lab/**`, one line each in `src/apps/registry.ts` and `src/apps/client.ts`, new `e2e/measure-lab.spec.ts`, game-list lines in any e2e spec that counts/lists games (grep first; tell dev B which lines if `language/layout.spec.ts` need it) |
| `fix/BUG-0043-tell-time-wrap`, then `fix/ENH-0055-hello-p` | BUG-0043, then ENH-0055 | dev D | 4514 / 4515 | BUG-0043: `src/apps/tell-time/client/**`, `e2e/tell-time.spec.ts`. ENH-0055: `src/client/styles.css`, and only the `p` rules in `src/apps/*/client/*.css` and `src/client/components/mascot/*.css` that relied on the override |
| `chore/TASK-0026-node-engines`, then `chore/TASK-0012-uptime` | TASK-0026, TASK-0012 | devops | 4516 | `package.json` (engines only), `.nvmrc`, `docs/development.md` prerequisites; new `.github/workflows/uptime.yml`, `docs/runbook.md` (uptime section + the ENH-0008 "planned" line) |
| `chore/TASK-0054-docs-catch-up` | TASK-0054 | tech-writer (one short pass) | – | `README.md`, `docs/user-guide*.md`, `docs/admin-guide.md` |

**Batch 2:**
| Branch | Item | Owner | Port | Start when | Owns |
|---|---|---|---|---|---|
| `feat/ENH-0056-focus-try-again` | ENH-0056 | any free dev | 4518 | ENH-0058 is on main | new hook/component in `src/client/components/game/`, the error branch of every `src/apps/*/client/App.tsx` (+App tests), `e2e/back-to-menu.spec.ts` |
| `feat/ENH-0049-percent-decimals` (stretch) | ENH-0049 | first free dev | 4517 | any time a slot is free | `src/apps/fraction-bakery/**`, `e2e/fraction-bakery.spec.ts` |
| `feat/ENH-0024-results-rate-limit` (stretch) | ENH-0024 | dev A | 4519 | BUG-0044 and ENH-0057 on main | `src/worker/routes/apps.ts`, `src/worker/auth/rate-limit.ts` (+tests) |

Port 4520 is spare. Known shared-file overlaps, resolved by the tech-lead at merge: `AppHost.tsx`
(BUG-0044 edits `submitResult`, ENH-0057 adds one render line), `rate-limit.ts` (ENH-0057, then
ENH-0024), fraction-bakery css (ENH-0055 vs ENH-0049: second to merge rebases), CHANGELOG.md
and french-check.md (every branch). Only the tech-lead or Scrum Master files backlog items.

## Merge order and who owns main
The tech-lead merges one branch at a time, squash, `<ID>: <title>`. **From each push until main's
CI (and, for code changes, the staging deploy) is green, the tech-lead session that pushed owns
main**, and no other merge starts. If that session ends first, it records "main owner: Scrum
Master" in the sprint log. The Scrum Master then starts a tech-lead whose first job is to get
main green. During the release window the Scrum Master owns main (holds all pushes until CI and
staging are green on the release commit).

1. TASK-0026 (tiny, proves CI on the new engines). Owner: tech-lead until CI green.
2. BUG-0043; TASK-0054 (docs only: no staging deploy); TASK-0012. After TASK-0012: devops runs
   one `workflow_dispatch` and owns that run's result; the tech-lead owns main CI.
3. **BUG-0044 (migration 0008)**. Owner: tech-lead until CI green **and** the staging deploy
   applied 0008.
4. **ENH-0057 (migration 0009)**, rebased onto BUG-0044, never before it. Same ownership rule.
5. TASK-0035 (rebased after ENH-0057, so the matrix covers `/api/admin/reports`).
6. ENH-0058 (any time after its review, but before ENH-0056); ENH-0049 if pulled in.
7. ENH-0055 (after ENH-0057, so the before/after screenshots include the report button).
8. ENH-0056 last (touches every game's App.tsx). Then ENH-0024 if pulled in.

## Risks
- **Two migrations in one sprint.** Numbers are fixed (0008 BUG-0044, 0009 ENH-0057), so the
  merge order is too. Both are additive. QA must verify rollback to v0.13.0 on a local D1 with
  0008 and 0009 applied, with saved rounds that carry keys and with stored reports.
- **ENH-0057 touches shared pages** (home, settings, rewards, admin, game host). Retro 03 and
  06 rules apply: language and layout specs on all 3 projects with CI fonts, and a grep of every
  spec for changed strings/rules. A layout mistake shows on every page, so this item gets the
  most review time.
- **Kid free text in a public repo.** Report text must never reach logs, job summaries, smoke
  output or fixtures. This is in the review checklist for ENH-0057.
- **E2E time.** Two new large-text matrices (report dialog, Measuring lab: every kind x level x
  string variant x 3 languages). If any shard goes over about 15 min, devops files a 4th-shard
  task. Do not trim coverage.
- **Uptime workflow:** the classifier block on workflow files from 2026-11-25 could come back. If
  it does, that is a blocker for the human, with no workaround. If production goes down, the owner
  gets a GitHub e-mail every hour. The runbook says what to do.
- **French check backlog:** new fr strings keep piling up in french-check.md while TASK-0046 (a
  native speaker read-through) is still open. That doesn't block anything, but the sheet grows.

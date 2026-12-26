# Working agreement

Changed only through a retro (Scrum Master records the change in `team/sprints/sprint-NN/retro.md`).

## Flow

```
new ──refine (tech-lead)──▶ ready ──developer──▶ in-progress ──▶ in-review
                                                    ▲                │ tech-lead review
                                                    └── changes ─────┤
                                                                     ▼ merge to main
              done ◀──QA pass── in-test ◀── auto-deploy to staging ──┘
                         │ QA fail → in-progress (+ note)
```

## Working with the stakeholder (stakeholder directive, 2026-11-25. Takes effect now, not via retro)
- The stakeholder writes requests in plain, non-technical language. Refining them into proper
  items is **our** job: the Scrum Master files them, and the tech-lead writes acceptance criteria
  and estimates. Never send a request back asking for technical detail. If intent is unclear,
  the Scrum Master asks one plain question about the *outcome* the stakeholder wants.
- Technical problems, risks or unknowns that need a human decision go to the Scrum Master as a
  **decision point** in the handoff: options, their effect on the kids/cost/time, and a
  recommendation. The Scrum Master passes it on in plain language. Every other technical choice
  is the team's to make.
- Anything a human must do by hand gets click-by-click steps, or better, gets automated away.
- Agents put user-facing questions under "Blockers / needs from human" in plain words that the
  Scrum Master can forward as-is.

## Ship first, docs later (stakeholder directive, 2026-12-07. Takes effect now, not via retro)
The stakeholder wants working apps in front of the kids faster and fewer tokens spent on docs.
This section overrides any other rule in this file that conflicts with it.
- **Docs never block a merge, `in-test`, `done` or a release.** There is no separate writer pass per item.
- **Per item the developer writes only:**
  - one CHANGELOG line;
  - inline code comments where the code needs them.
  No "doc changes needed" lists in the handoff.
- **Update the docs only when someone needs them:**
  - the runbook, for ops-critical changes (rollback limits, secrets, deploy steps). Devops does this in the same change;
  - an ADR, for a real architecture decision;
  - the user guide, once per sprint at sprint review, in a short pass covering only what changed for kids or parents;
  - `docs/architecture.md`, only when the tech-lead judges it misleading.
- **No release notes files.** The CHANGELOG plus the Scrum Master's review message is enough.
- **Handoffs and logs stay short:** outcome, branch or SHA, test counts, blockers. Aim for 15 lines or fewer.
- **No tech-writer agent** unless the stakeholder asks for docs, or the tech-lead flags a doc as blocking someone.

## Definition of Ready
- Clear title from the user's point of view
- Acceptance criteria (Given/When/Then) in the item
- Effort estimated (S/M/L); L or smaller
- Dependencies known

## Definition of Done
- Acceptance criteria met and verified by QA on staging
- Unit tests for new logic; e2e test for user-visible flows; CI green
- Code reviewed and merged to `main` by tech-lead
- CHANGELOG line added. Other docs follow the "Ship first, docs later" rules and never block Done.
- No new S1/S2 bugs introduced
- Item status `done`, handoff logged

## Branching & commits
- `main` is protected in spirit: only tech-lead merges, always deployable.
- Branches: `feat/<ID>-slug`, `fix/<ID>-slug`, `chore/<ID>-slug`.
- Commit messages: `<ID>: <imperative summary>`. Squash-merge.

## Parallel work (retro sprint 00)
- Before fanning out, the Scrum Master gives each parallel agent an explicit list of files it
  owns. An agent never edits files owned by another agent in the same batch.
- Every agent starts work with `git checkout -b <branch> main` on current `main`, even inside
  an isolated worktree.
- Only one agent per parallel batch creates backlog items. The others list proposed items in
  their handoff for the Scrum Master or tech-lead to file.

## Docs and releases (retro sprint 01)
- ~~Docs in the same merge.~~ Superseded on 2026-12-07 by "Ship first, docs later".
- Every parallel agent gets its own `E2E_PORT` and `CLOUDFLARE_DEV_REGISTRY_PATH` in the brief.
- Before devops tags a release, the Scrum Master holds other pushes to `main` until CI and
  staging are green on the release commit.

## Parallel work (retro sprint 02)
- No agent edits or commits in the shared main checkout. Each agent works in its own worktree
  or clone and pushes from there, and that includes team/ bookkeeping.
- After pushing a merge or deploying, record the state in the item or sprint log first, before
  doing anything slow such as watching CI. A stalled agent can then be resumed from git.

## Cloud sessions (2026-12-07)
- The team may run in Claude Code on the web: a Linux cloud sandbox with no access to the
  stakeholder's PC. Use `python3 scripts/backlog.py`. The Windows notes below do not apply there.
- There is no `.env` in the cloud. Deploys run through GitHub Actions secrets as before. For
  local e2e runs, `.dev.vars` comes from `node scripts/ensure-dev-vars.mjs`.
- Run only one Scrum Master session at a time, either local or cloud, never both.

## Local environment notes (Windows dev machine only, retro sprint 00)
- Python: `py -3 scripts/backlog.py ...` (`python3` is not on PATH).
- npm: `NODE_OPTIONS=--use-system-ca` (corporate TLS inspection). If `npm ci` fails with
  ENOTEMPTY, delete `node_modules` and retry.
- curl: add `--ssl-no-revoke`.
- The agent sandbox may reject chained heredoc shell commands. Use the editor tools or a
  script file instead.

## Environments
| Env | Deployed from | Who triggers | Purpose |
|---|---|---|---|
| local | working tree | anyone | dev + unit/e2e |
| staging | every merge to `main` | CI | QA verification, review demo |
| production | tag `vX.Y.Z` / manual workflow | devops after human "go" | public |

## Sprint
- A sprint is one planned batch sized by capacity (start: 20 points; then last sprint's velocity).
- Sprint ends when committed items are done or blocked → review → retro → planning.
- S1 bugs interrupt the sprint; everything else waits for planning.

## Severity
S1 site down / data loss / security / core flow blocked · S2 major feature broken, no workaround ·
S3 workaround exists or minor feature · S4 cosmetic.

## Layout and releases (retro sprint 03)
- Any change to text or layout on shared pages (home, settings, header) runs `e2e/language.spec.ts` and
  `e2e/layout.spec.ts` on all 3 projects with CI-like fonts (`FONTCONFIG_FILE` mapping system-ui to
  DejaVu Sans) before merge.
- In a cloud session, agents never try to push release tags. The Scrum Master gives the human the exact tag
  and SHA in the review message, and the human creates it in GitHub (Releases → new tag on that commit).

## Large text and backlog IDs (retro sprint 04)
- Every new game or page ships with fixed-seed e2e tests (page clock pinned to a constant) at 320 px / 200 % text that
  cover every question kind and level, using the shared `expectWholeWords` and button spill/overlap checks.
- Before filing a backlog item from a branch, check `git ls-tree --name-only <branch> team/backlog/` across all remote
  branches and take the next free ID.

## Housekeeping and workflow trust (retro sprint 05)
- Every agent removes its scratchpad worktree (or at least `node_modules` and build output) when its handoff is
  done; the reviewer removes the developer's worktree after merging. Disk is shared and limited.
- Security-relevant workflow logic never trusts `github.event.*` alone (re-runs reuse old event data); read live
  state via the API and fail closed. Assumptions about repo visibility or environments are recorded in an ADR.

## Main and test coverage (retro sprint 06)
- The reviewer who merges owns `main` until its CI is green. If `main` goes red, fixing it comes before any other merge.
- When a UI rule or string changes, grep every e2e spec for the old rule, not only the specs the item owns.
  Fixed-seed large-text e2e covers every string variant per language (longest words, 24-hour/afternoon lines),
  not only every question kind.

## Merge-time rules (retro sprint 07)
- A merge that adds a D1 migration, changes a game's level range, or adds or removes a game also adds
  its line to the Roll back section of `docs/runbook.md` in the same merge. Don't leave it in the item log only.
- A branch that changes shared CSS or shared game components (`src/client/components/game/`, global styles)
  gets the full e2e on desktop, mobile and tablet against the current `main` at merge time. Games that landed
  after the branch was cut are covered too.

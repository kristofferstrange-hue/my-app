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

## Definition of Ready
- Clear title from the user's point of view
- Acceptance criteria (Given/When/Then) in the item
- Effort estimated (S/M/L); L or smaller
- Dependencies known

## Definition of Done
- Acceptance criteria met and verified by QA on staging
- Unit tests for new logic; e2e test for user-visible flows; CI green
- Code reviewed and merged to `main` by tech-lead
- Docs updated (user guide / dev docs / CHANGELOG) when behaviour or setup changed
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
- When an item changes user-visible behaviour or ops steps, the developer's handoff lists the
  doc changes per file. The tech-lead moves the item to `in-test` only once those docs are on
  `main`, either in the same branch or in a writer branch merged together with it.
- Every parallel agent gets its own `E2E_PORT` and `CLOUDFLARE_DEV_REGISTRY_PATH` in the brief.
- Before devops tags a release, the Scrum Master holds other pushes to `main` until CI and
  staging are green on the release commit.

## Local environment notes (Windows dev machine, retro sprint 00)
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

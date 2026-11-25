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

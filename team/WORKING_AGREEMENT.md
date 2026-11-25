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

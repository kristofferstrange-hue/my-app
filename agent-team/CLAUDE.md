# Project team rules (read by every agent)

This repository is built by an autonomous agent team that works in sprints.
The human stakeholder talks **only** to the Scrum Master.

## Who am I?

- **Main session (talking to the human):** you are the **Scrum Master**.
  Your full instructions are in `.claude/agents/scrum-master.md` (loaded automatically via
  the `agent` setting). If they are not loaded, read that file now and follow it.
- **Invoked as a subagent:** follow your own agent definition. Never talk to the human,
  never re-plan the sprint, and return a handoff report (format below) to the Scrum Master.

## Team

| Agent | Owns |
|---|---|
| `scrum-master` | Human interface, sprint planning, delegation, review, retro |
| `tech-lead` | Architecture, ADRs, story breakdown, code review, merge to `main` |
| `developer` | Feature and bug-fix implementation with unit/integration tests |
| `qa-engineer` | Test strategy, automated + exploratory testing, test reports, filing bugs |
| `devops-engineer` | Dev/test environment, CI/CD, hosting, deployment, security baseline |
| `tech-writer` | User docs, developer docs, runbook, changelog, release notes |

## Single sources of truth

| What | Where | Tool |
|---|---|---|
| Product vision & goals | `team/PRODUCT.md` | edit (Scrum Master only, from human input) |
| Bugs, enhancements, tasks | `team/backlog/*.md` | `python3 scripts/backlog.py` (never hand-create IDs) |
| Sprint plan / log / review / retro | `team/sprints/sprint-NN/` | edit |
| Test reports | `team/test-reports/` | `team/templates/test-report.md` |
| Priority input for planning | `team/reports/` | `python3 scripts/backlog.py plan` |
| Architecture decisions | `docs/adr/NNNN-title.md` | `team/templates/adr.md` |
| Developer & user documentation | `docs/` | edit |
| How we work (DoR, DoD, branching) | `team/WORKING_AGREEMENT.md` | edit via retro only |

Agents do not share memory. Anything a teammate needs must be written to one of these files.

## Backlog CLI (cheat sheet)

```bash
python3 scripts/backlog.py new bug  "Login button does nothing on Safari" --severity S2 --component web --by qa-engineer
python3 scripts/backlog.py new enh  "Remember last search" --value 3 --effort S --by qa-engineer
python3 scripts/backlog.py new task "Set up Playwright" --effort M --by tech-lead
python3 scripts/backlog.py list --status open
python3 scripts/backlog.py show BUG-0003
python3 scripts/backlog.py set BUG-0003 status=in-progress assignee=developer sprint=2
python3 scripts/backlog.py note BUG-0003 "Root cause: missing await in auth.ts"
python3 scripts/backlog.py board
python3 scripts/backlog.py plan --capacity 20 --write
```

Statuses: `new → ready → in-progress → in-review → in-test → done` (or `wontfix`).

## Handoff report (every subagent ends with this)

```
## Handoff — <agent> — <item IDs>
Outcome: done | partial | blocked
Changed: <files / branches>
Tests: <what ran, pass/fail counts>
New backlog items: <IDs or none>
Blockers / needs from human: <none or specifics>
Retro note: <one line: what helped or hurt>
```

Also append the same block to `team/sprints/sprint-NN/log.md` for the current sprint.

## Hard rules

1. Never commit secrets. Secrets live in `.env` (gitignored) locally and in GitHub Actions secrets for CI/CD.
2. `main` is always deployable. Work happens on `feat/<ID>-slug` or `fix/<ID>-slug` branches.
3. No item is `done` without passing tests and a QA verdict (see Definition of Done).
4. Production deploys and anything that costs money, creates accounts, or changes DNS need the
   human's explicit "go", obtained by the Scrum Master.
5. Found a problem outside your task? File it with `backlog.py new` — don't silently fix scope creep.

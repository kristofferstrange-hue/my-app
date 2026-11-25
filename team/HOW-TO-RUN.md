# Agent team scaffold

An autonomous Claude Code software team. You talk to **one** agent, the Scrum Master. It runs the team,
and the team plans, builds, tests, documents and publishes a public web app.

> The tech-writer replaces this README with the product README during Sprint 0.
> This guide is also kept as `team/HOW-TO-RUN.md`.

## Team

```
              You (stakeholder / product owner)
                          │  /sprint-start  /sprint-run  /status  /report  /release
                          ▼
                  scrum-master (main session)
     ┌──────────┬─────────┼──────────────┬──────────────┐
 tech-lead  developer  qa-engineer  devops-engineer  tech-writer
     └──────────┴─────────┴──── shared files ────┴──────────────┘
   team/backlog  team/sprints  team/test-reports  docs/  CHANGELOG.md
```

| Loop | Mechanism |
|---|---|
| Bugs & enhancements → developers | QA (and you via `/report`) file items with `scripts/backlog.py new`. Developers pick up `ready` items. |
| Priorities → Scrum Master | `backlog.py plan` ranks everything by severity/value, age and effort, and writes `team/reports/sprint-input-*.md` |
| Test evidence | `team/test-reports/` with GO/NO-GO verdicts |
| Docs | `docs/` + `CHANGELOG.md` + release notes per sprint |
| Publishing | GitHub Actions → staging on every merge; production on your `/release` |

## Prerequisites (your part)

The full step-by-step guide is `team/SETUP-GUIDE.md`. In short:
1. Install **Git**, **GitHub CLI**, **Node.js LTS**, **Python 3** and **Claude Code**. Docker is optional.
2. Create a GitHub account and a **private** repo for the project (`gh repo create`).
3. Create a free **Cloudflare** account. Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as
   GitHub secrets. Agents never handle your passwords.

## Start

```bash
cp -r agent-team/. ~/code/my-app/   # or unzip into the project folder
cd ~/code/my-app && git init && git add -A && git commit -m "Agent team scaffold"
claude                              # main session starts as scrum-master (see .claude/settings.json)
```

Then:

| You type | What happens |
|---|---|
| `/sprint-start` | First time: product interview → stack and hosting ADRs → dev/test env, CI/CD, docs skeleton → walking skeleton on a public URL. After that: ranked sprint proposal for you to approve. |
| `/sprint-run` | The team works through the sprint and checks in only for decisions, blockers or S1s. It finishes with a review and retro. |
| `/status` | Status in 10 lines or fewer |
| `/report <text>` | You file a bug or idea; you get back an ID and when it will be handled |
| `/release` | Your "go" for production: deploy, smoke test the public URL, release notes |

You can also just talk to the Scrum Master in plain Norwegian or English.

## Control points (deliberate)

`.claude/settings.json` makes these actions **ask** you before they run: `git push`, deploys
(`wrangler`, `fly`, `vercel`), `gh secret`/`gh release`/`gh workflow run`, and `rm -rf`. Force-push
and reading `.env` are **denied**. Routine work (git commit/branch/merge, npm, tests, docker compose,
the backlog CLI) runs freely. Once you trust the pipeline, move `git push` to `allow` so the team
can run fully unattended. Production then stays gated by the manual workflow and the Release
policy in `team/PRODUCT.md`.

## Files

```
CLAUDE.md                     shared rules every agent reads
.claude/agents/*.md           6 role definitions (scrum-master + 5 team members)
.claude/commands/*.md         your slash commands
.claude/settings.json         main agent = scrum-master, permissions
scripts/backlog.py            backlog CLI (stdlib Python, no deps)
team/PRODUCT.md               vision and release policy (filled in during Sprint 0)
team/WORKING_AGREEMENT.md     flow, DoR, DoD, branching, environments
team/templates/               test report, sprint plan/review/retro, ADR
team/{backlog,sprints,test-reports,reports}/
docs/                         developer and user documentation
```

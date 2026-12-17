# Documentation index

Maintained by `tech-writer`. Owners keep their docs technically correct. The tech-writer edits
for clarity and consistency.

## For users

| Doc | Owner | Read it when you want to |
|---|---|---|
| [User guide](user-guide.md) | tech-writer | Sign in, ask for an account, change language, see today's goal, play "Tell the time" (also "Match the clock"), "World trip", "Pattern hunt", "Fraction bakery" and "Measuring lab", leave a game, send a problem or idea with "Tell us", dress up Otto on My rewards |
| [First sign-in for the grown-up](runbook.md#parent-create-the-grown-up-account) | devops | Make the first grown-up account on `/setup` with a one-time code |
| [Admin guide](admin-guide.md) | tech-writer | Read and close the kids' "Tell us" reports, add a kid or a grown-up, see all users, approve or reject account requests, choose a new PIN if you forgot yours |

## For developers

| Doc | Owner | Read it when you want to |
|---|---|---|
| [Architecture](architecture.md) | tech-lead | Understand components, API, data model, the learning-app plug-in contract |
| [ADR-0001: Application stack](adr/0001-stack.md) | tech-lead | Know why we use Workers + React + Hono + D1, and how auth works |
| [ADR-0002: Hosting and CI/CD](adr/0002-hosting.md) | devops | Know Worker and D1 names, pipelines, secrets |
| [Development](development.md) | devops | Set up and run the app locally, npm scripts, env vars |
| [Testing](testing.md) | qa-engineer | Know the test levels and how to run each suite |
| [Contributing](../CONTRIBUTING.md) | tech-writer | Branch, commit, file backlog items, add a learning app or a translation |

## For operations

| Doc | Owner | Read it when you want to |
|---|---|---|
| [Runbook](runbook.md) | devops | Deploy, roll back, run migrations, rotate secrets, make an admin recovery code, check rate limits and "Tell us" reports, react to an uptime e-mail, handle incidents |
| [Changelog](../CHANGELOG.md) | tech-writer | See what changed in each release |

## Other places

- Release notes per sprint: [`docs/release-notes/`](release-notes/), [Sprint 01](release-notes/sprint-01.md) and
  [Sprint 02](release-notes/sprint-02.md); v0.11.0 (nb + en, released 2026-12-08):
  [`team/sprints/sprint-04/release-notes-v0.11.0.md`](../team/sprints/sprint-04/release-notes-v0.11.0.md).
- Product vision and constraints: [`team/PRODUCT.md`](../team/PRODUCT.md).
- How the team works: [`team/WORKING_AGREEMENT.md`](../team/WORKING_AGREEMENT.md).
- How to run the agent team: [`team/HOW-TO-RUN.md`](../team/HOW-TO-RUN.md).

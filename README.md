# SkillQuest

A gamified learning web app for kids aged 10–14. It is built from small games that each train
one skill. Kids earn points, streaks, levels and rewards. A parent manages the accounts.

- Sign in with a username and a PIN. There is no open sign-up. Kids can ask for an account, and a
  parent approves it.
- The UI is available in English, Norwegian (bokmål) and French. Each user chooses their own
  language.
- No personal data, no ads and no trackers.
- Runs on the Cloudflare free tier: one Worker that serves a React SPA and a Hono API, with D1.

## Live app

Production is live (v0.14.0), in English, Norwegian (bokmål) and French.

- Games: Math, Tell the time, World trip, Pattern hunt, Fraction bakery and Measuring lab.
- Production: `https://skillquest.<account-subdomain>.workers.dev`
- Staging: `https://skillquest-staging.<account-subdomain>.workers.dev`

The real subdomain is not published in this repo.

## Quick start

Needs Node 22 (see `.nvmrc`). No Cloudflare account is needed to run the app locally.

```bash
git clone <repo-url> && cd <repo>
npm install
npm run dev
```

Then open <http://localhost:5173>.

You should see the SkillQuest hello page, and <http://localhost:5173/api/health> should answer
`{"status":"ok","db":"ok","version":"dev"}`. See [docs/development.md](docs/development.md) for
the full setup and all npm scripts.

## Documentation

| Doc | For |
|---|---|
| [User guide](docs/user-guide.md) | Kids and parents using the app |
| [Admin guide](docs/admin-guide.md) | The parent who manages accounts |
| [Architecture](docs/architecture.md) | How the system is built, including the learning-app plug-in contract |
| [Development](docs/development.md) | Local setup, scripts, env vars |
| [Runbook](docs/runbook.md) | Deploy, rollback, secrets, incidents |
| [Contributing](CONTRIBUTING.md) | Branches, commits, backlog CLI, adding games and translations |
| [Changelog](CHANGELOG.md) | What changed |
| [All docs](docs/README.md) | Full index, including ADRs and testing |

## How this repo is built

An autonomous agent team builds this app in sprints. To run the team, see
[team/HOW-TO-RUN.md](team/HOW-TO-RUN.md).

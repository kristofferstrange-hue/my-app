# Sprint 00 — Bootstrap — log

Goal: stack chosen, backlog seeded, dev env + CI/CD in place, walking skeleton live on a public
Cloudflare URL, first test report logged.

Note for all agents: on this Windows machine `python3` is not on PATH. Use `py -3 scripts/backlog.py ...`
(or `python scripts/backlog.py ...`).

## Entries

## Handoff — tech-lead — ADR-0001, architecture, backlog seed (TASK-0001..0009, ENH-0001..0020, BUG-0001)
Outcome: done
Changed: `docs/adr/0001-stack.md`, `docs/architecture.md`, `team/backlog/*.md` (30 items); branch `chore/sprint0-architecture` squash-merged to `main` (also commits the Scrum Master's `team/PRODUCT.md` and this sprint folder).
Tests: n/a (no product code). Backlog CLI `list` checked: 30 items, 13 ready.
New backlog items: see list below.
Blockers / needs from human: none for tech-lead. Devops (TASK-0001) will need GitHub secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
Retro note: `--body-file` made seeding easy. `backlog.py set` crashes on the Windows cp1252 console (BUG-0001); work around it with `PYTHONIOENCODING=utf-8`.

**Stack:** TypeScript. One Cloudflare Worker (static assets) serves a React 19 + Vite SPA and a Hono `/api`, with D1 (SQLite, plain SQL migrations), i18next (en/nb), PBKDF2 + pepper PIN hashing, D1-backed sessions and rate limits, Vitest (+ workers pool) and Playwright.

**Walking skeleton:** TASK-0002 (pinned).
**Bootstrap tasks (pinned):** devops TASK-0001 (dev env + CI/CD + hosting + ADR-0002), QA TASK-0003 (test strategy + e2e harness + smoke), writer TASK-0004 (docs skeleton).

Seeded items (points: S=1, M=3, L=5):

| ID | Title | Pts | Value | Status |
|---|---|---|---|---|
| TASK-0001 | Dev environment, CI/CD and Cloudflare hosting (ADR-0002) | 5 | 5 | ready |
| TASK-0002 | **Walking skeleton**: hello page + /api/health with D1, deployed to staging | 3 | 5 | ready |
| TASK-0003 | Test strategy, Playwright e2e harness and smoke suite | 3 | 5 | ready |
| TASK-0004 | Documentation skeleton | 1 | 4 | ready |
| TASK-0005 | Database schema and migrations | 3 | 5 | ready |
| ENH-0001 | i18n foundation (en/nb) | 3 | 4 | ready |
| ENH-0002 | Sign in with username and PIN | 3 | 5 | ready |
| ENH-0003 | Guessing PINs is blocked (rate limiting) | 1 | 5 | ready |
| TASK-0006 | Create the first admin with a script | 1 | 4 | ready |
| TASK-0007 | Learning-app plug-in contract, registry, progress API | 3 | 5 | ready |
| ENH-0004 | Landing page lists my learning apps | 3 | 5 | ready |
| ENH-0005 | Per-user language setting | 1 | 4 | ready |
| ENH-0006 | Request an account | 3 | 4 | ready |
| ENH-0007 | Admin: list and create users | 3 | 4 | new |
| ENH-0008 | Admin: edit or delete a user | 3 | 4 | new |
| ENH-0009 | Admin: approve or reject account requests | 3 | 4 | new |
| ENH-0010 | Tell the time: read an analog clock | 5 | 5 | new |
| ENH-0011 | Tell the time: match digital to analog | 3 | 4 | new |
| ENH-0012 | Tell the time: points, streaks, levels | 3 | 4 | new |
| ENH-0013 | Tell the time: feedback on wrong answers | 1 | 5 | new |
| TASK-0008 | Security headers and CSP | 1 | 4 | new |
| ENH-0014 | Kid-friendly responsive layout / a11y | 3 | 3 | new |
| ENH-0015 | (later) Math game | 5 | 3 | new |
| ENH-0016 | (later) Grammar game | 5 | 2 | new |
| ENH-0017 | (later) Badges across games | 3 | 3 | new |
| ENH-0018 | (later) Admin sees kids' progress | 3 | 3 | new |
| ENH-0019 | (later) Tell the time: set the clock hands | 3 | 3 | new |
| ENH-0020 | (later) Daily goal and streak | 1 | 2 | new |
| TASK-0009 | (later) Scheduled purge of old rows | 1 | 2 | new |
| BUG-0001 | backlog.py set crashes on Windows console (S3, tooling) | 1 | – | new |

Bootstrap = 12 pts. Refined v1 after the skeleton = 21 pts, all ready, with dependencies in each
item. Order: TASK-0005, ENH-0001, ENH-0002, ENH-0003, TASK-0006, TASK-0007, ENH-0004, ENH-0005,
ENH-0006. Remaining v1 = 25 pts (estimated, still to refine). Later = 21 pts.
Note: the score ranks ENH-0003 above ENH-0002, but ENH-0003 depends on ENH-0002.

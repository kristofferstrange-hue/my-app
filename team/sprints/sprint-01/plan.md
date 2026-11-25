# Sprint 01 — plan

- **Goal:** A kid can sign in securely on the live site, with an account the parent created, in their chosen language (English/Norwegian).
- **Capacity:** 20 points (last velocity: 12 pts bootstrap + pipeline follow-ups; using the default 20)
- **Approved by human:** yes — 2026-11-25 ("I trust in your recommendations, just get it done")

## Committed
| ID | Title | Pts | Owner | Why now |
|---|---|---|---|---|
| TASK-0005 | Database schema and migrations | 3 | developer | Foundation for users, sessions, progress |
| ENH-0001 | App speaks English and Norwegian (i18n) | 3 | developer | Must-have; every new screen depends on it |
| ENH-0002 | Sign in with username and PIN | 3 | developer | Core of the sprint goal; measure PBKDF2 CPU on staging early |
| BUG-0002 | http → https redirect / refuse | 1 | developer | QA: must be fixed before login is in production |
| TASK-0008 | Security headers and CSP | 1 | developer | QA: must be fixed before login is in production |
| ENH-0003 | Lockout after too many wrong PINs | 1 | developer | Protects kids' accounts |
| TASK-0013 | First admin via one-time setup code (ADR-0003) | 3 | developer + devops | Nobody can sign in on staging/prod without it |
| ENH-0007 | Admin: list and create users | 3 | developer | Parent needs to create the kids' accounts |
| ENH-0005 | Per-user language setting | 1 | developer | Must-have |
| TASK-0010 | Recover admin access (recovery code) | 1 | developer + devops | Avoid locking the parent out |

Total: 20 points.
Build order: TASK-0005 → ENH-0001 → ENH-0002 → ENH-0003 → TASK-0013 → ENH-0007 → ENH-0005 → TASK-0010.
The BUG-0002 → TASK-0008 track runs in parallel from day 1.

## Stretch
| ID | Title | Pts |
|---|---|---|
| BUG-0001 | backlog.py Windows crash | 1 |
| TASK-0007 | Learning-app plug-in contract, registry, progress API | 3 |
| ENH-0004 | Start page lists my learning apps | 3 |

## Risks & dependencies
- **PIN hashing vs the free-tier CPU limit (10 ms).** Measure on staging in ENH-0002. Expect 10–20k
  PBKDF2 iterations. The pepper protects against a leaked database.
- **Workflow permissions.** Adding the recovery job may trigger a one-time permission prompt. If so,
  the fallback is to extend an existing workflow.
- **Order of work.** ENH-0006 (request an account) is deferred until ENH-0009 (approve/reject), so
  requests are never created that nobody can approve.
- **Production timing.** Login must not reach production before BUG-0002 and TASK-0008 are done.

## Decisions from the human
- 2026-11-25: Scope approved as recommended (sign-in this sprint; game list together with the clock game in Sprint 2).
- 2026-11-25: Kids do not change their own PIN in v1; the parent sets and resets PINs.

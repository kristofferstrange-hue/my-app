# Sprint 04 — log

## Handoff — tech-lead — refinement (ENH-0006, ENH-0009, ENH-0040, ENH-0043, ENH-0037, BUG-0019, BUG-0021, ENH-0039, ENH-0024, ENH-0023, TASK-0050)
Outcome: done
Changed: branch chore/sprint-04-refinement; the 11 items above are refined and `ready` (via backlog.py); team/sprints/sprint-04/tech-lead-input.md
Re-estimates: ENH-0040 M → L; ENH-0006/0009 value 4 → 5; ENH-0024 value 3 → 2
Recommended: committed 19 = ENH-0006, ENH-0009, ENH-0040, ENH-0043, ENH-0037, ENH-0039, BUG-0019, BUG-0021, TASK-0050; stretch ENH-0023, ENH-0024
Migrations: 0006 (ENH-0040, additive column); no migration for account requests (table and DB layer already on main)
Tests: none run (refinement only)
New backlog items: none
Blockers / needs from human: please tag v0.10.0 at 234e284 before the sprint-04 release, so the database updates go out one release at a time.
Retro note: account-request DB layer and the rate-limit key built in sprint 01 make ENH-0006/0009 smaller than they look.

## Handoff — developer — ENH-0006, ENH-0009
Outcome: done (both in-review, ship together)
Changed: branch feat/ENH-0006-account-requests (CI green at 287c962). POST /api/auth/requests; GET/approve/reject /api/admin/requests; /request page + sign-in link; "Requests (N)" on /admin; new error code REQUESTS_FULL (common.json en/nb/fr); CHANGELOG; fr strings in sprint-03/french-check.md "Sprint 04"
Tests: lint, typecheck, build OK; npm test 1160 + 47 scripts pass (19 new route tests, 12 new component tests); e2e full 3 projects with CI fonts: 482 pass, 2 fail = layout.spec:156 kid/settings (known TASK-0050 flake, not touched); language.spec + layout.spec rerun: only the same :156 flake
New backlog items: none (proposed: add /request to e2e/layout.spec.ts after batch D merges; architecture.md API table still lists the planned POST /api/account-requests)
Blockers / needs from human: none
Retro note: e2e for a rate-limited public endpoint is local-only (staging edge overwrites the test client IP); the route tests carry the limits.

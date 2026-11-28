# Sprint 01 — review

- **Goal met:** yes. A kid can sign in securely on the live site with an account the parent created, in their chosen language. They can also play "Tell the time" (levels 1–3).
- **Velocity:** all 20 of 20 committed points, plus stretch items BUG-0001 (1), TASK-0007 (3) and ENH-0004 (3). We also delivered work requested during the sprint: the ENH-0010 prototype, ENH-0025 (parent account on staging) and TASK-0037 (mascot pick).
- **Staging:** https://skillquest-staging.eikeli.workers.dev · **Production:** https://skillquest.eikeli.workers.dev (v0.5.0, 869d343)
- **Test report:** `team/test-reports/2026-11-28-sprint-01-regression.md`. Verdict: GO. 1,021 automated checks passed, 0 failed, 0 new defects.

## Done
| ID | Title | Pts |
|---|---|---|
| TASK-0005 | Database schema and migrations | 3 |
| ENH-0001 | English and Norwegian (i18n) | 3 |
| ENH-0002 | Sign in with username and PIN | 3 |
| BUG-0002 | http → https | 1 |
| TASK-0008 | Security headers and CSP | 1 |
| ENH-0003 | Lockout after too many wrong PINs | 1 |
| TASK-0013 | First admin via one-time setup code | 3 |
| ENH-0007 | Admin: list and create users | 3 |
| ENH-0005 | Per-user language setting | 1 |
| TASK-0010 | Recover admin access | 1 |
| BUG-0001 (stretch) | backlog.py Windows crash | 1 |
| TASK-0007 (stretch) | Learning-app plug-in contract | 3 |
| ENH-0004 (stretch) | Start page lists my learning apps | 3 |
| ENH-0025 (added) | Parent account on staging | – |
| TASK-0037 (added) | Mascot concepts; stakeholder picked Otto | 1 |

Releases this sprint: v0.2.0, v0.3.0, v0.4.0, v0.5.0.

## Not done (returned to backlog)
| ID | Title | Reason |
|---|---|---|
| ENH-0010 | Tell the time | The prototype slice (levels 1–3) is live. It stays in-test until the stakeholder confirms a kid has played it on production. Levels 4–5 and the rest of the scope move to sprint 2. |

## Quality
Open bugs S1/S2/S3/S4: 0/0/5/3. New this sprint: bugs BUG-0004 to BUG-0010, and enhancements ENH-0022 to ENH-0030 (several of these came from the stakeholder).

## Input for next planning
- The draft Sprint 2 goal from the tech-lead is to make Tell the time complete for the kids:
  - levels 4–5 (the ENH-0010 remainder)
  - the match mode (ENH-0011)
  - points and level-up (ENH-0012)
  - an explanation when the answer is wrong (ENH-0013)
  - Otto the mascot (ENH-0022, ENH-0027, ENH-0028)
  - phone layout bugs (BUG-0006, BUG-0007, BUG-0010)
  - session expiry (BUG-0009)
  - CI flake (BUG-0004)
- From the stakeholder: sounds and music (ENH-0030).
- From QA: staging QA credentials as CI secrets (TASK-0028). Without them, signed-in checks on staging fall back to local runs.

## Release decision
Recommendation: release, which is done. v0.5.0 is live under release policy B: the stakeholder gave an explicit go for Tell the time, QA gave a GO, and there are no S1 or S2 bugs.

# Sprint 03 — review

- **Goal met:** yes. Second game (math), stickers and medals, Tell the time + Math in French, admin edit + progress view. Plus stretch: sounds and music, math levels 6-8 (tables, division).
- **Velocity:** 19 of 20 committed points done (TASK-0046, the French wording check, waits for the stakeholder's contact after release). Stretch done: ENH-0030, ENH-0038, TASK-0045 (production smoke proof pending release). Unplanned: BUG-0018, BUG-0020, TASK-0047.
- **Staging:** main 234e284 green. **Production:** still v0.7.0 (1e2a391). Cloud session cannot push tags; the human tags.
- **Test report:** `team/test-reports/2026-12-08-sprint-03-sounds-tables-rc.md` — verdict **GO for v0.10.0 at 234e284** (supersedes the v0.8.0 / v0.9.0 candidates; includes migrations 0004 + 0005).

## Done
| ID | Title | Pts |
|---|---|---|
| ENH-0015 | Math game: + and − within 20 | 5 |
| ENH-0008 | Admin: edit, reset PIN, unlock, delete | 3 |
| ENH-0018 | Admin: each kid's progress per game | 1 |
| ENH-0035 | Reward track: stickers and medals | 3 |
| ENH-0036 | French platform (migration 0005) | 3 |
| ENH-0041 | Tell the time + Math in French | 3 |
| BUG-0014 | e2e seed timeouts / SQLITE_BUSY | 1 |
| ENH-0030 | Sounds and music (stretch) | 3 |
| ENH-0038 | Math: tables and division (stretch) | 3 |
| TASK-0045 | Smoke job in Playwright image (stretch; prod proof at release) | 1 |
| BUG-0018, BUG-0020, TASK-0047 | unplanned fixes | – |

## Not done (returned to backlog)
| ID | Title | Reason |
|---|---|---|
| TASK-0046 | French wording check | Stakeholder's contact checks live after release (stakeholder decision) |
| ENH-0037, ENH-0040 | Fast-tap line, Otto outfits | Stretch, not started |

## Quality
Open bugs S1/S2/S3/S4: 0/0/1/6. New this sprint: BUG-0018..0021, ENH-0042, ENH-0043, TASK-0047..0050.

## Input for next planning
ENH-0006 + ENH-0009 (kids ask for an account, admin approves — stakeholder wants it), ENH-0040 (Otto outfits), ENH-0043 + ENH-0037 (kind messages), BUG-0019/BUG-0021 (word breaks at 320 px), ENH-0039 (math to 100/1000), TASK-0046 fixes once the contact answers.

## Release decision
Recommendation: release v0.10.0 at 234e284 (QA GO, 0 S1/S2). Human: gave "go" for this content (v0.8.0 + French); will push the tag later.

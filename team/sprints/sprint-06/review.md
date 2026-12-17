# Sprint 06 review

**Goal:** faster CI, Fraction bakery levels 4-5 (ENH-0048), Tell the time "Match the clock" (ENH-0011), daily goal (ENH-0020).
**Goal met:** yes. Released as v0.13.0 from `42c27d7` on 2026-12-17 (Deploy production run 50071293632, smoke 11/11, Worker version `ecd46358`). Migration 0007 applied to prod.

## Done (12)
TASK-0061 (CI e2e in 3 shards, ~8.6 min per shard instead of ~18 min), ENH-0048, ENH-0011, ENH-0020, ENH-0054,
BUG-0039, BUG-0040, BUG-0041, BUG-0022, BUG-0030, plus the added BUG-0017 and BUG-0042.

## Not done
Stretch items ENH-0049, ENH-0052 and TASK-0059 were not started and go back to the backlog.

## Quality
RC report `team/test-reports/2026-12-16-sprint-06-rc.md`: GO on 12a2763. Unit 1857/1857, scripts 83/83, e2e 847 passed / 0 failed
(3 projects). Rollback to v0.12.0 verified on a local D1 with 0007 and data from all the new features.
Open bugs S1/S2/S3/S4: 0/0/1 (BUG-0044)/1+ (BUG-0043 and older S4s).

## New from testing
BUG-0044 (S3, rare double save when the reply is lost), BUG-0043 (S4, nb "ettermiddagen" split at 320-375 px),
ENH-0056 (focus on the could-not-save screen), ENH-0055 (`.hello p` overrides game styles).
From the stakeholder: ENH-0057 (in-app bug/idea report).

## Notes
- Hit a 5-hour API limit once mid-review; the agents resumed cleanly after the reset.
- Main went red once (mascot e2e vs the new daily-goal heading) and the merge queue stalled overnight before it was fixed.

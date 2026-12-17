# Sprint 06 retro

Source: "Retro note" lines in log.md.

## Went well
- The sharded CI (TASK-0061) cut feedback time by more than half, and its shard listing proved every test still runs exactly once.
- Stacking dependent branches (BUG-0039 -> ENH-0048, ENH-0054 -> BUG-0022) kept merges ordered.
- QA's random-seed sweep and the rollback run on the old build found real issues before release.

## Hurt
- Main went red after the ENH-0020 merge and the queue stalled overnight with nobody owning it.
- A UI rule change (Got it no longer sticky) left an old-rule assertion in french.spec that the developer never ran; only branch CI caught it.
- The fixed-seed 200 % e2e covered every question kind but not every text variant (nb afternoon time), so BUG-0043 slipped through.

## Changes (applied to WORKING_AGREEMENT.md, "Main and test coverage (retro sprint 06)")
1. The reviewer who merges owns main until CI is green; if main goes red, fixing it comes before any other merge.
2. When a UI rule or string changes, grep every e2e spec for the old rule, not only the owned ones; fixed-seed large-text
   e2e covers every string variant per language (e.g. the longest words, 24-hour/afternoon lines), not only every question kind.

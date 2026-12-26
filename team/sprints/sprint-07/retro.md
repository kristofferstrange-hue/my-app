# Sprint 07 — retro

## What helped
- Fixed-seed 320 px / 200 % checks found real overflows before review: 4 layout bugs, long French unit words, and "sjokoladeplata:".
- The merge-time full e2e rerun caught Measuring lab breaking under ENH-0055.
- QA checked answers from the numbers on screen, not from the generator: 690 questions, 0 mismatches.

## What hurt
- Rollback facts sat in item logs and needed a catch-up task (TASK-0063) before the tag.
- "The logs mask the URL" was an untested assumption (BUG-0045 and BUG-0049).
- Old worktrees and logs fill the shared scratchpad.

## Changes (applied to WORKING_AGREEMENT.md)
1. **Runbook at merge:** any merge that adds a migration, changes a level range, or adds or removes a game also adds its Roll back line in `docs/runbook.md` in the same merge.
2. **Shared code means a full rerun:** a branch that changes shared CSS or `src/client/components/game/` gets the full e2e on 3 projects against the current main at merge time. The checks the item owns are not enough.

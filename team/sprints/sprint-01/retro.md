# Sprint 01 — retro

## What helped
- File ownership per agent and starting each branch from `origin/main` (from the sprint-00 retro) worked. There were no duplicate IDs this sprint.
- The release guard, which only allows production after staging is green, made the four production releases routine.
- The 375 px screenshots and the first real app found bugs that the empty states had hidden: the card's screen-reader name and the title overlap.
- Code comments such as "release = remove the id here" turned the production enable step into a one-line change.

## What hurt
- **Docs lagged behind behaviour changes.** QA found TASK-0010 AC6 (runbook) unfinished, and the user guide described features that weren't built yet.
- **Many agents pushing to main within minutes** caused:
  - sprint-log rebase conflicts on every push;
  - cancelled, superseded CI runs, so no complete green run was seen for a while;
  - port and dev-registry clashes between worktrees.
- **QA cannot sign in on staging** without reading `.env`, so signed-in checks fell back to local runs (TASK-0028).

## Changes to the working agreement (max 2)
1. **Docs in the same merge.** When an item changes user-visible behaviour or ops steps, the developer's handoff lists the doc changes per file. The tech-lead does not move the item to `in-test` until those docs are merged to main, either in the same branch or in a writer branch merged together with it.
2. **Quiet main for releases, and per-worktree ports.** Each parallel agent uses its own `E2E_PORT` and `CLOUDFLARE_DEV_REGISTRY_PATH`, and the Scrum Master assigns them in the brief. Before devops tags a release, the Scrum Master holds other pushes to main until CI and staging are green on that commit.

## Follow-up from last retro: did it work?
Yes. Explicit file ownership and one backlog-item creator per batch prevented ID clashes and conflicting doc edits. Starting from `origin/main` removed the manual re-branching.

# Sprint 02 — retro

## What helped
- Exact "choices for the tech-lead" lists and exact stakeholder rules made reviews and rework quick. One example is the final nb wording table.
- Probing through the results API and seeding progress data let QA prove the level and tricky-time rules in seconds.
- The "stop on red" rule kept two releases from going out on a red main, after new npm advisories appeared overnight.

## What hurt
- **Docs passes cost a lot of time and tokens.** Each item needed a separate writer branch and an extra review round trip. The stakeholder changed this on 2026-12-07 with "ship first, docs later".
- **Agents committed in the shared main checkout.** This left uncommitted files from other agents, caused rebase blocks and once left the checkout on the wrong branch.
- **Three agents stalled mid-task.** Two of them stalled after pushing or deploying, so the Scrum Master had to recover state from git and GitHub.
- **Host memory limits** on long local e2e runs.

## Changes to the working agreement (max 2)
1. **Ship first, docs later.** This is a stakeholder directive and is already in `WORKING_AGREEMENT.md`.
2. **Never work in the main checkout.** Every agent works in its own worktree or clone and pushes from there, including for team/ bookkeeping. After a merge, an agent records the state before doing anything slow, so a stall can be picked up from git.

## Follow-up from last retro
- Docs in the same merge: it worked, but it was too expensive. It is now replaced.
- Quiet main for releases: it worked, and both releases were tagged on verified commits.

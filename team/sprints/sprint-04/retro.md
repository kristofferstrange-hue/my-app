# Sprint 04 — retro

## What helped (from retro notes)
- One push per merge, bookkeeping folded into the same push, waiting for CI in between: main stayed green at low CI cost.
- Shared checks (`expectWholeWords`, per-button spill/overlap sweep) found real large-text bugs fast; fixed seeds made them deterministic.
- Root-cause probes (14/120 vs 0/120) made flaky-test reviews quick.
- Tag-push deploy with release guard + container smoke ran end to end with no manual steps.

## What hurt
- Large-text bugs kept reappearing because layout tests drew one random question kind; new pages built in parallel failed the stricter shared check after merge.
- Backlog IDs clashed between parallel branches.
- Rate limits and a GitHub billing stop paused work twice.

## Changes to the working agreement (max 2)
1. Every new game or page ships with fixed-seed e2e at 320 px / 200 % text covering every question kind and level, using the shared whole-word + button spill/overlap checks.
2. Before filing a backlog item, check `git ls-tree` on all remote branches for the next free ID.

## Follow-up from last retro — did it work?
- CI-like fonts before merge on shared pages: yes, caught most splits before QA.
- Human creates tags from a `release/vX.Y.Z` branch: yes, v0.11.0 and v0.11.1 went out cleanly.

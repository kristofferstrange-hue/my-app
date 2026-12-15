# Sprint 05 — retro

## What helped
- Pure-function release guard and admin-code guard with fake inputs + mutation checks made security reviews fast.
- Fixed-seed case tables made "every kind x level x language at 320/200" cheap for new games.
- Developers flagging risks in handoffs (q:all global lock) let the tech lead reverse a refinement decision cheaply.
- One push per merge with bookkeeping folded in, plus paths-ignore, kept CI cost low.

## What hurt
- Billing stop left main without CI for days; local runs stood in.
- A re-run reuses old event data (`github.event.*`) — almost bypassed the public-repo guard.
- Disk filled with ~30 scratch worktrees (~900 MB each).
- CI e2e grew to its 20-min timeout.

## Changes to the working agreement (max 2)
1. Agents remove their scratchpad worktree (and node_modules) when their handoff is done; reviewers remove the developer's worktree after merging.
2. Security-relevant workflow logic never trusts `github.event.*` alone; assumptions about repo visibility or environment go in an ADR.

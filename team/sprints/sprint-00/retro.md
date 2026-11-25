# Sprint 00 — retro

## What helped (from retro notes)
- ADR-0001 and architecture.md written first, which kept parallel work and docs consistent.
- Seeding the backlog with `--body-file` was fast.
- Testing the deploy pipeline against a mocked Cloudflare API meant the first real staging and
  production deploys were green on the first try.
- The guard that requires a green staging deploy before production, plus automatic provisioning
  of D1 and PIN_PEPPER, turned the first production release into one tag push.

## What hurt
- Parallel worktrees started from an old commit, so agents had to re-branch from `main` by hand.
- Two agents created the same backlog ID (TASK-0010), and two wrote the same docs
  (runbook, development) in parallel.
- Windows quirks:
  - `python3` is not on PATH;
  - the cp1252 console crashes `backlog.py set` (BUG-0001);
  - corporate TLS inspection breaks npm;
  - `npm ci` fails with ENOTEMPTY;
  - curl needs `--ssl-no-revoke`.
- The first human-setup instructions were too technical (corrected by stakeholder directive).

## Changes to the working agreement (max 2)
1. **Parallel work:** before fanning out, the Scrum Master gives each agent an explicit list
   of files it owns. Each agent starts with `git checkout -b <branch> main`. Only one agent per
   batch creates backlog items; the others list proposed items in their handoff.
2. **Windows environment notes:** these go in the working agreement, and every brief points to
   them.

## Follow-up from last retro — did it work?
n/a (first sprint)

# Sprint 03 — retro

## What helped
- Parallel developers in their own worktrees, with explicit file ownership, delivered 9 items in one day.
- "Prove the test catches it" (naive-rebuild sabotage for migrations, failing-first for flakes) gave real confidence in risky changes.
- Reviewers reverting quickly on a red main kept staging green.

## What hurt
- The cloud session cannot push tags or delete branches, so releases stall on the human.
- Concurrent pushes cancel main CI runs; ACs needing "N clean main runs" are slow.
- A home-page text change broke the 320 px layout because the reviewer ran only the app's own specs; CI fonts are wider than local ones.
- The 5-hour rate limit stopped several agents mid-task (resuming worked).

## Changes to the working agreement (max 2)
1. **Layout-touching changes run the shared layout specs.** Any change to text shown on shared pages (home, settings, header) runs `language.spec` + `layout.spec` on all 3 projects with CI-like fonts (`FONTCONFIG_FILE` → DejaVu Sans) before merge.
2. **Releases from the cloud need the human's tag.** The SM gives the human the exact tag + SHA in the review message; agents never try to tag from the cloud.

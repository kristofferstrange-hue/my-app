# Sprint 03 — log

## Handoff — tech-lead — refinement: ENH-0008 ENH-0018 ENH-0015 ENH-0035 ENH-0036 ENH-0037 ENH-0030 TASK-0045 BUG-0014
Outcome: done
Changed: branch `chore/sprint-03-refinement` (local, not pushed): team/backlog/*, team/sprints/sprint-03/{tech-lead-input.md,log.md}
Estimates: ENH-0008 M, ENH-0018 S, ENH-0015 L (slice 1: +/- within 20), ENH-0035 M (reward track), ENH-0036 M (fr platform), ENH-0041 M (tell-time fr), TASK-0046 S (fr check), BUG-0014 S, ENH-0030 M, TASK-0045 S, ENH-0037 S, ENH-0040 M, ENH-0038 M, ENH-0039 M
Committed (20): ENH-0008, ENH-0018, ENH-0015, ENH-0035, ENH-0036, ENH-0041, TASK-0046, BUG-0014
Stretch: ENH-0030, TASK-0045, ENH-0037, ENH-0040, ENH-0038
Tests: none run (refinement only)
New backlog items: ENH-0038, ENH-0039 (math slices), ENH-0040 (Otto outfits), ENH-0041 (tell-time fr), TASK-0046 (fr check)
Blockers / needs from human: TASK-0046 needs someone who speaks French to check a one-page list of sentences (about 15 minutes) once French is on the test site.
Retro note: the CLI has only set/note, so the acceptance criteria live in log notes; the empty item templates still show "Given / When / Then".

## Handoff — developer — BUG-0014
Outcome: done (in-review)
Changed: branch `fix/BUG-0014-e2e-seed`: e2e/helpers/local-d1.ts (cross-worker mkdir lock around every wrangler write; `retryOnServerError` 500/503), new e2e/helpers/seed.ts (`seedLearner`/`deleteLearner`/`signInAsAdmin`/`SEEDED_TIMEOUT_MS`, takes `appId`, for math ENH-0015), e2e/tell-time.spec.ts (5 seeded describes: timeout 120 s, use the shared helper), e2e/helpers/local-d1.test.ts (+6 unit tests)
Tests: lint + typecheck green. Local tell-time x 3 projects, 2 runs: every seeded test first-try green except ENH-0012 (axe color-contrast, sandbox-only: same failure on main's e2e code with the sandbox's older Chromium 1243). Branch CI full run 47801054705: 362 passed, 0 flaky, 0 failed; CI 47802609413: 362 passed, 0 flaky (2 full runs in a row).
New backlog items: none (proposed: task "sandbox Chromium 1243 vs Playwright 1.65.1 (1255): axe color-contrast fails ENH-0012 locally")
Blockers / needs from human: none. Main-CI "3 runs without SQLITE_BUSY" AC can only be checked after merge.
Retro note: sandbox browsers do not match Playwright 1.65.1; PLAYWRIGHT_BROWSERS_PATH pointing at a symlinked 1255 -> 1243 copy in the scratchpad works without installing.

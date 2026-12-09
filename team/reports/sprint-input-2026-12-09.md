# Sprint planning input — 2026-12-09

Capacity: **20 points** · proposed: **20 points** · open bugs by severity: S1=0, S2=0, S3=0, S4=12
Items done to date: 82

## Proposed scope (ranked)

| ID | Title | Sev/Value | Pts | Score | Reported by | Notes |
|---|---|---|---|---|---|---|
| TASK-0011 | Add .env.example for tooling variables (blocked by agent file-permission rule) | value 3 | 1 | 40.7 | devops-engineer | needs refinement |
| TASK-0012 | Hourly uptime check of production /api/health (GitHub Actions schedule) | value 3 | 1 | 40.7 | devops-engineer | needs refinement |
| TASK-0014 | Ignore Python __pycache__/ in .gitignore | value 3 | 1 | 40.7 | tech-lead | needs refinement |
| ENH-0023 | After I create a kid, I see a "give this to your child" card with the nickname and PIN reminder | value 3 | 1 | 40.3 | tech-lead |  |
| TASK-0015 | Smoke check: no third-party requests while loading / | value 3 | 1 | 40.3 | tech-lead | needs refinement |
| TASK-0017 | Docs: Norwegian user guide (user-guide.nb.md) once sign-in has Norwegian text | value 3 | 1 | 40.3 | tech-writer | needs refinement |
| TASK-0024 | e2e: clean up the test users the admin spec creates on staging (after ENH-0008) | value 3 | 1 | 40.3 | tech-lead |  |
| TASK-0026 | package.json engines: require Node >= 22.22.0 (react-router 8.5.3 needs it) | value 3 | 1 | 40.3 | tech-lead |  |
| TASK-0028 | CI: store the staging QA test accounts as GitHub secrets so sign-in e2e runs on staging | value 3 | 1 | 40.3 | tech-lead |  |
| TASK-0035 | Tests: admin authz matrix driven from the real route list (every /api/admin route refuses learners and strangers) | value 3 | 1 | 40.0 | tech-lead |  |
| TASK-0036 | Decision: require a GitHub approval before a production admin recovery code is created | value 3 | 1 | 40.0 | tech-lead | needs refinement |
| TASK-0039 | Tests: shared constants for greeting strings (asserted in 10 files) | value 3 | 1 | 39.3 | tech-lead | needs refinement |
| TASK-0041 | e2e: make local layout checks catch Linux-font overflow (wide fallback font in layout.spec.ts or Linux Playwright container) | value 3 | 1 | 39.3 | tech-lead | needs refinement |
| TASK-0042 | Docs: add e2e/tell-time.spec.ts to the testing.md harness layout | value 3 | 1 | 39.3 | tech-lead | needs refinement |
| TASK-0044 | e2e: remove leftover admin sign-in waits and retries:2 now that the zero-admin spec is isolated; update testing.md 2.5/2.7 | value 3 | 1 | 39.0 | scrum-master | needs refinement |
| TASK-0048 | Dev env: cloud sandbox Chromium build matches Playwright 1.65.1 (check ENH-0012 contrast failure locally) | value 3 | 1 | 36.7 | scrum-master | needs refinement |
| TASK-0046 | French wording check by a French speaker (UI and Tell the time), like TASK-0038 | value 3 | 1 | 36.7 | tech-lead | carry-over from sprint 3 |
| ENH-0047 | Pattern hunt: detective level with shape-and-colour patterns and missing numbers | value 3 | 1 | 36.3 | tech-lead |  |
| TASK-0052 | Add /request page to e2e/layout.spec.ts (3 projects, no horizontal overflow) | value 3 | 1 | 36.3 | tech-lead | needs refinement |
| TASK-0053 | CI: skip full CI for docs/team-only pushes (paths-ignore) to save Actions minutes | value 3 | 1 | 36.3 | scrum-master | needs refinement |

## Next in line (not in capacity)

| ID | Title | Sev/Value | Pts | Score | Reported by | Notes |
|---|---|---|---|---|---|---|
| TASK-0054 | Docs out of date since v0.10.1: README says production not released and only en/nb; user guide lacks Math, French, Music/Sounds; user/admin guide and runbook still call ENH-0008 (unlock, kid PIN reset) planned | value 3 | 1 | 36.3 | tech-writer | needs refinement |
| ENH-0011 | Tell the time: match a digital time to the right analog clock | value 4 | 3 | 30.4 | tech-lead | carry-over from sprint 2 |
| ENH-0020 | Daily goal and streak across all games | value 2 | 1 | 28.7 | tech-lead | needs refinement |
| TASK-0009 | Scheduled clean-up of old login attempts, requests and results | value 2 | 1 | 28.7 | tech-lead | needs refinement |
| ENH-0021 | After signing in, I land on the page I originally opened | value 2 | 1 | 28.3 | developer | needs refinement |
| ENH-0024 | Limit how often one user can send game results, so one account cannot flood the database | value 2 | 1 | 28.3 | tech-lead |  |
| TASK-0021 | Local lint passes when agent worktrees exist under .claude/ | value 2 | 1 | 28.3 | tech-lead |  |
| TASK-0023 | Docs: move the parent /setup steps from the runbook into the admin guide (after TASK-0010) | value 2 | 1 | 28.3 | tech-lead |  |
| TASK-0025 | Lint: forbid importing zod directly outside src/shared/zod.ts (no-restricted-imports) | value 2 | 1 | 28.3 | tech-lead |  |
| TASK-0027 | CI: run Lighthouse (performance + accessibility) against the built site | value 2 | 1 | 28.3 | tech-lead |  |
| TASK-0032 | e2e: one shared signInAsAdmin/showInLanguage in e2e/helpers/auth.ts, and a rule that specs needing a language create their own user | value 2 | 1 | 28.0 | tech-lead |  |
| TASK-0033 | Dev env: per-worktree CLOUDFLARE_DEV_REGISTRY_PATH and E2E_PORT so parallel worktrees do not crash each other | value 2 | 1 | 28.0 | tech-lead |  |
| TASK-0034 | Staging: prove the admin recovery code end to end (QA redeems one) and record the run in the runbook | value 2 | 1 | 28.0 | tech-lead |  |
| ENH-0048 | Fraction bakery: equal fractions and simplest form, with pictures that show why | value 4 | 3 | 27.9 | tech-lead |  |
| ENH-0049 | Fraction bakery: fractions as percent and decimals on a 100-square bar | value 4 | 3 | 27.9 | tech-lead |  |

## Scoring

score = (base + min(age_days,60)/3) / sqrt(points); bug base S1=100 S2=60 S3=30 S4=10 (+20 regression); enhancement/task base = value×12; S1 bugs +1000 (always first, ignore capacity); pinned +500. Points: S=1, M=3, L=5.

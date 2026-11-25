# Sprint planning input — 2026-11-25

Capacity: **20 points** · proposed: **20 points** · open bugs by severity: S1=0, S2=0, S3=2, S4=1
Items done to date: 4

## Proposed scope (ranked)

| ID | Title | Sev/Value | Pts | Score | Reported by | Notes |
|---|---|---|---|---|---|---|
| ENH-0003 | Guessing PINs is blocked after a few wrong tries | value 5 | 1 | 60.0 | tech-lead |  |
| ENH-0013 | Tell the time: when I answer wrong, the app shows me why | value 5 | 1 | 60.0 | tech-lead | needs refinement |
| ENH-0005 | I can choose my language and the app remembers it | value 4 | 1 | 48.0 | tech-lead |  |
| TASK-0006 | Create the first admin account with a script | value 4 | 1 | 48.0 | tech-lead |  |
| TASK-0008 | Security headers and CSP on every response | value 4 | 1 | 48.0 | tech-lead | needs refinement |
| TASK-0010 | Recover admin access when the only admin forgets the PIN or after PIN_PEPPER rotation | value 3 | 1 | 36.0 | tech-writer | needs refinement |
| TASK-0011 | Add .env.example for tooling variables (blocked by agent file-permission rule) | value 3 | 1 | 36.0 | devops-engineer | needs refinement |
| TASK-0012 | Hourly uptime check of production /api/health (GitHub Actions schedule) | value 3 | 1 | 36.0 | devops-engineer | needs refinement |
| ENH-0002 | Sign in with my username and PIN | value 5 | 3 | 34.6 | tech-lead |  |
| ENH-0004 | After signing in I see the learning apps I can play | value 5 | 3 | 34.6 | tech-lead |  |
| TASK-0005 | Database schema and migrations for users, requests, sessions and progress | value 5 | 3 | 34.6 | tech-lead |  |
| TASK-0007 | Learning-app plug-in contract, registry and progress API | value 5 | 3 | 34.6 | tech-lead |  |

## Next in line (not in capacity)

| ID | Title | Sev/Value | Pts | Score | Reported by | Notes |
|---|---|---|---|---|---|---|
| BUG-0001 | backlog.py set crashes on Windows console when printing the change summary | S3 | 1 | 30.0 | tech-lead | needs refinement |
| BUG-0002 | Site opens over plain http:// without switching to secure https:// | S3 | 1 | 30.0 | qa-engineer | needs refinement |
| ENH-0001 | The app speaks English and Norwegian (i18n foundation) | value 4 | 3 | 27.7 | tech-lead |  |
| ENH-0006 | I can ask for an account and wait for a parent to approve it | value 4 | 3 | 27.7 | tech-lead |  |
| ENH-0007 | Admin: see all users and create a new user | value 4 | 3 | 27.7 | tech-lead | needs refinement |
| ENH-0008 | Admin: edit or delete a user | value 4 | 3 | 27.7 | tech-lead | needs refinement |
| ENH-0009 | Admin: approve or reject account requests | value 4 | 3 | 27.7 | tech-lead | needs refinement |
| ENH-0011 | Tell the time: match a digital time to the right analog clock | value 4 | 3 | 27.7 | tech-lead | needs refinement |
| ENH-0012 | Tell the time: earn points, streaks and level up | value 4 | 3 | 27.7 | tech-lead | needs refinement |
| ENH-0010 | Tell the time: read an analog clock and pick the right time | value 5 | 5 | 26.8 | tech-lead | needs refinement |
| ENH-0020 | Daily goal and streak across all games | value 2 | 1 | 24.0 | tech-lead | needs refinement |
| TASK-0009 | Scheduled clean-up of old login attempts, requests and results | value 2 | 1 | 24.0 | tech-lead | needs refinement |
| ENH-0014 | Kid-friendly, responsive layout that works on tablets and phones | value 3 | 3 | 20.8 | tech-lead | needs refinement |
| ENH-0017 | Earn badges for milestones across all games | value 3 | 3 | 20.8 | tech-lead | needs refinement |
| ENH-0018 | Admin: see each kid's progress per game | value 3 | 3 | 20.8 | tech-lead | needs refinement |

## Scoring

score = (base + min(age_days,60)/3) / sqrt(points); bug base S1=100 S2=60 S3=30 S4=10 (+20 regression); enhancement/task base = value×12; S1 bugs +1000 (always first, ignore capacity); pinned +500. Points: S=1, M=3, L=5.

# Sprint 08 — tech-lead input (refinement 2026-12-28)

Base: main 2738e48 (production runs v0.14.0, code 231cf7a). All 14 items are `ready`, with criteria, technical notes and test
notes in the item (`backlog.py show <ID>`). Every new string: en, nb, fr. No new npm packages.

## Capacity
The plan has 22 points and sprint 07 delivered 25. **BUG-0045 goes from S (1) to M (3)**, so committed is now **24**. The other 13 estimates are unchanged.
BUG-0045 grew because masking breaks the way the smoke job gets the address, so that job has to be rebuilt too (see Decisions).
ENH-0017 is an M only with the scope in the item. If something must go: ENH-0060 first, then TASK-0064. Leave the stretch items until batch 2 is in review.

## Decisions
- **BUG-0045: mask everywhere.** GitHub drops a job output that contains a masked value, so the smoke job must find and mask the address itself, with a check that it is not empty. The smoke
  step name and the failure report artifact also show the address today; both go. **No other code merges before this one**, because every code merge deploys to staging and prints the address again.
- **ENH-0061 before ENH-0019 and ENH-0062** (ADR-0007). It changes the contract every game is built on. Going first, new texts are written once in the final form. Going last, the largest item would be
  moved right before release. All three start now; only the merge order is fixed.
- **ENH-0062 Robot route:** 5 puzzles a round, up to 3 tries each, 5 levels. Repeat comes on levels 4-5 as "Do the list N times", one simple control instead of nested blocks. Buttons only, no drag and drop. The
  puzzle is a number that both sides turn into the same grid; the server simulates every try, and any route that reaches the goal counts. Unknown fields give 400. No migration. A prototype made 200 solvable puzzles on each level.
- **ENH-0017 badges: ten badges, on My rewards, migration 0010 needed.** Level and days in a row can go down, so an earned badge must be stored. Existing progress counts from the first visit, without a backfill.
  New table only, so v0.14.0 never touches it. This changes the 2026-12-07 note (badges inside the reward track): that track is ordered by XP, and badges are not. They still share one page.
- **ENH-0019:** a third mode with buttons as the main way and dragging as an extra. Same answer shape and data version 3, no migration.
- **BUG-0048** also covers "Requests (0)", which has the same fault. **TASK-0064** also adds `r:` and `q:`, which are missing too.
- **ADR:** only ADR-0007.

## Dependabot (TASK-0065)
| PR | Update | Decision |
|---|---|---|
| 11 | hono 4.13.26 | Now |
| 5 | @types/react 19.3.4 | Now |
| 9 | setup-node 7.2.0 | Now, after checking the pinned SHA against the v7.2.0 tag (I could not reach that repository) |
| 8 (red) | cloudflare group | In part: wrangler 4.177.0 and vitest-plugin 1.13.2, with vite-plugin at the latest 1.x. **vite-plugin 2 postponed**: it no longer reads `wrangler.jsonc`, which our whole deploy is built on |
| 7 | vitest 5 | Postponed: test runner major, own item |
| 3 | jsdom 31 | Postponed: four majors, needs a newer Node 22 than we promise, nothing we need |
| 6 | @types/node 26 | Not while we run Node 22 |

The part of PR 8 we take is untested as a combination; the package ranges allow it. If it goes red, leave the Cloudflare group out and take the other three. No PR was merged or closed.

## Batches, file ownership, branches, ports
`E2E_PORT` as below; `CLOUDFLARE_DEV_REGISTRY_PATH` = a folder in the agent's own scratchpad. Every agent branches from current main in its own worktree and removes it after handoff.

**Batch 1 (in parallel, start now):**
| Branch | Item | Owner | Port | Owns (only these) |
|---|---|---|---|---|
| `fix/BUG-0045-mask-address`, then `chore/TASK-0065-dependencies` | BUG-0045, TASK-0065 | devops | 4511 / 4512 | BUG-0045: `.github/workflows/{_deploy,uptime}.yml`, `.github/scripts/cf-deploy.mjs`, new `scripts/cf-deploy-mask.test.mjs`, `scripts/admin-code.test.mjs`, one line in `docs/runbook.md`. TASK-0065: `package.json`, `package-lock.json`, `.github/actions/setup/action.yml`, `.github/dependabot.yml` |
| `feat/ENH-0061-lazy-game-texts` | ENH-0061 | dev A | 4513 | `src/apps/{types,check,client}.ts` (+tests), `src/client/i18n/**` code (not the JSON), `src/client/main.tsx`, text loading in `src/client/pages/AppHost.tsx` (+test), `src/client/components/home/AppCard.tsx`, `useGameTitle` in `admin/{Reports,UserProgress}.tsx`; for each existing game: `manifest.ts`, new `i18n/card.json`, only the `title`/`description` lines in `i18n/*.json`, only the i18n setup line in `client/*.test.tsx`; the demo-counter fixture |
| `feat/ENH-0062-robot-route` | ENH-0062 | dev B | 4514 | new `src/apps/robot-route/**`, new `e2e/robot-route.spec.ts`. After ENH-0061 is on main: one line in `src/apps/registry.ts`, game-list lines in `e2e/{back-to-menu,game-p-rules,mascot}.spec.ts`, Roll back line in `docs/runbook.md` |
| `fix/ENH-0059-digital-size`, then `feat/ENH-0019-set-clock` | ENH-0059, ENH-0019 | dev C | 4515 / 4516 | `src/apps/tell-time/**` (not `manifest.ts`, nor the lines dev A owns), `e2e/tell-time.spec.ts`; ENH-0019: Roll back line in `docs/runbook.md` |
| `feat/ENH-0023-child-card` (with BUG-0048) | ENH-0023, BUG-0048 | dev D | 4517 | `src/client/pages/AdminPage.tsx` (+test), `src/client/components/admin/**` (not `useGameTitle`), `src/client/i18n/{en,nb,fr}/admin.json`, `e2e/{admin-users,account-requests,report}.spec.ts` |
| `fix/BUG-0047-slip-line`, then `fix/ENH-0060-sum-size`, then `chore/TASK-0064-rate-limit-table` | BUG-0047, ENH-0060, TASK-0064 | dev E | 4518 / 4519 / – | `fraction-bakery.css`, `e2e/fraction-bakery.spec.ts`; `measure-lab.css`, `e2e/measure-lab.spec.ts`; `docs/architecture.md` section 2 |

**Batch 2:**
| Branch | Item | Owner | Port | Start when | Owns |
|---|---|---|---|---|---|
| `feat/ENH-0017-badges` | ENH-0017 | first free dev (D or E) | 4520 | ENH-0061 on main (same `AppHost.tsx` and `types.ts`) | new `migrations/0010_user_badges.sql` + migration test, new `src/shared/badges.ts`, new `src/worker/db/badges.ts`, `src/worker/routes/{apps,me}.ts` (+tests), `src/apps/types.ts` (`badges` in the answer), `RewardsPage.tsx` (+test), `src/client/components/rewards/**`, the notice in `AppHost.tsx`, `rewards.json` (en/nb/fr), `src/worker/db/schema.test.ts`, `e2e/{rewards,reward-notice,language,layout}.spec.ts`, Roll back line in `docs/runbook.md` |
| `fix/BUG-0046-sound-key` (stretch) | BUG-0046 | first free dev | 4521 | any time | `src/client/audio/**`, the `SoundProvider` line in `src/client/App.tsx`, `e2e/sounds.spec.ts` |
| `feat/ENH-0033-practise` (stretch) | ENH-0033 | dev C | 4522 | ENH-0019 on main | `src/apps/tell-time/**`, `e2e/tell-time.spec.ts` |

Known overlaps, resolved by the tech-lead at merge: tell-time tests and texts (ENH-0061, ENH-0019), `Reports.tsx` (ENH-0061, BUG-0048), `docs/runbook.md`, `CHANGELOG.md` and
`team/sprints/sprint-03/french-check.md` (append only). Only the tech-lead or Scrum Master files backlog items.

## Merge order and who owns main
One merge at a time, squash, `<ID>: <title>`. The tech-lead session that pushes owns main until CI and the staging deploy are green (retro 06). If it ends first, it writes "main owner: Scrum Master" in the log.

1. **BUG-0045.** Before the next merge: count the address in the staging run's logs and step names; it must be 0. Print the count only.
2. TASK-0065 (proves the new tools on staging before the features).
3. BUG-0047, ENH-0059, ENH-0060, ENH-0023 with BUG-0048, TASK-0064, in the order they are ready.
4. **ENH-0061**, with full e2e on 3 projects against current main.
5. ENH-0019, then **ENH-0017 (migration 0010)**; staging must have applied 0010.
6. **ENH-0062** last of the committed items, full e2e on 3 projects. ENH-0017 and ENH-0062 can swap.
7. BUG-0046 and ENH-0033 if pulled in.

Merge-time rules from retro 07: ENH-0017 (migration) and ENH-0062 (new game) **must** have their Roll back line in the same merge; ENH-0019 adds one too, because an open round is refused after a rollback. Any branch
that touches global styles or `src/client/components/game/` gets the full e2e on desktop, mobile and tablet against current main. No item is planned to touch them; if one does, the rule applies.

## Decision point for the human (does not block the sprint)
**Old deploy logs.** About 200 earlier runs show the app's address, also in step names, so deleting only the logs is not enough. The app is behind sign-in, so the risk is low.
- A: leave them. No work; the address can still be found by someone who looks.
- B: delete the old deploy runs once BUG-0045 is proven on production. Cannot be undone, and the release guard needs the runs of a tagged commit to redeploy that version, so keep the newest production and staging runs until the next release.
- Recommendation: B, right after the v0.15.0 release. Copies made by others cannot be removed.

## Risks
- **BUG-0045 can hide a broken smoke test:** without an address Playwright tests a local server and goes green. The item requires a hard failure.
- **ENH-0061 touches every game.** A mistake shows as raw text keys. Full e2e at merge, and it gets the most review time with ENH-0062.
- **ENH-0062 is a full L.** If it is not in review when ENH-0017 merges, release without it: it is one line in the registry.
- **Rollback to v0.14.0:** QA tests it on a local D1 with 0010 applied, with stored badges, Robot route progress and Set the clock rounds, then rolls forward.
- **E2e time:** shards were about 10 min in sprint 07. Two new large-text sets come in. If a shard passes 15 min, devops files a 4th-shard task; do not trim coverage.
- **Disk:** 18 GB free and many old worktrees. Each agent removes its own at handoff (retro 05).

# Sprint 08 — log

## Handoff — tech-lead — refinement of 14 items (BUG-0045, ENH-0062, ENH-0017, ENH-0019, ENH-0061, ENH-0023, ENH-0059, ENH-0060, BUG-0047, BUG-0048, TASK-0065, TASK-0064; stretch ENH-0033, BUG-0046)
Outcome: done. All 14 are `ready`; batches, ports, file ownership and merge order are in `tech-lead-input.md`.
Changed: main 4d9e2f1 (team/ and docs/ only): 14 items, tech-lead-input.md, ADR-0007 (game texts load with the game); this entry.
Estimates: BUG-0045 S -> M (masking empties the job output the smoke job gets its address from). Committed is 24 points instead of 22; the rest unchanged.
Order: BUG-0045 before any other code merge. ENH-0061 before ENH-0019 and ENH-0062. Migration 0010 belongs to ENH-0017.
Dependabot: take 11, 5, 9 and part of 8; postpone 3, 6, 7 and vite-plugin 2. No PR merged or closed.
Tests: none run (no code changed). A throwaway prototype of the Robot route generator made 200 solvable puzzles on each of 5 levels.
New backlog items: none. TASK-0065 will propose items for vite-plugin 2 and vitest 5.
Blockers / needs from human: none blocking. Decision: delete about 200 old deploy runs that show the app's address (recommended after v0.15.0), or leave them.
Retro note: Reading how each job passes the address on, not only where it is printed, showed that masking alone would have broken the smoke test.

## Handoff — devops-engineer — BUG-0045
Outcome: done, in review. The count check on a real staging run is still open (after the merge).
Changed: branch `fix/BUG-0045-mask-address`: `_deploy.yml`, `uptime.yml`, `cf-deploy.mjs`, new `scripts/cf-deploy-mask.test.mjs`, `admin-code.test.mjs`, runbook, CHANGELOG.
Tests: lint and typecheck ok; test:scripts 91/91. The new workflow checks fail against the old `_deploy.yml`. Vitest and Playwright not run locally (no app code changed).
Only provable on staging: GitHub shows `***` everywhere (count 0), the address lookup works in the Playwright container, smoke runs all specs. Uptime: its first run after the merge.
New backlog items: none filed. Proposed: the address is also written in 36 tracked files (docs/release-notes/ and team/), so masking logs alone does not hide it.
Blockers / needs from human: none for the merge. Decision needed on those files, together with the one on old deploy logs.
Retro note: Searching the repo itself for the address, not only the logs, showed the bigger leak.

## Handoff — tech-lead — BUG-0045 (review and merge)
Outcome: done, in-test. Merged to main as ed455bd without changes to the branch.
Review: the address is masked before any other output, also on error paths. The Cloudflare secrets reach only the smoke job's lookup step; Playwright runs in a later step without them. Admin-code guard unchanged. Losing the smoke report is acceptable: the masked log still names the failing spec, and the specs can be rerun locally.
Proof: Deploy staging 52340109137 green. Address count in all job logs, step names and annotations: 0 (the same count on old run 50143992615: 5). No artifacts. Smoke 11/11 against staging, health version ed455bd.
Not checked: the job summary page cannot be fetched from the cloud session. By code it only gets D1, pepper and admin-code lines.
Tests: lint, typecheck, test:scripts 91/91 on the merge result. CI 52340109096: green.
Open for QA: the run summary, the next Uptime run on this code, and the same count after the next production deploy.
New backlog items: none.
Blockers / needs from human: none.
Retro note: running the count on an old run first showed that a 0 means something.

## Handoff — developer (dev D) — ENH-0023, BUG-0048
Outcome: done, in review. Branch `feat/ENH-0023-child-card`, cut from 79e67c5.
Changed: new `ChildCard.tsx`; `AdminPage`, `NewUserForm`, `AccountRequests`, `Reports` (heading only, not `useGameTitle`), `admin.css`, `admin.json` en/nb/fr, `admin-users` and `account-requests` e2e, CHANGELOG, french-check.md.
Choices: opening the card moves the focus to Close (the Approve button is gone by then, and the card can be off screen). Editing or deleting the user removes the card.
Tests: lint, typecheck and build green. Vitest 2131 tests: 2130 passed in one full run, plus 1 test added afterwards (AdminPage file rerun, green). Script tests 83 passed. E2e (admin-users, account-requests, report, a11y, layout, admin-progress; desktop, mobile, tablet) 181 passed, 2 skipped.
Note: `npm test` with its normal 5 s limit was red twice on the loaded machine: timeouts in the fraction-bakery (both runs) and pattern-hunt (one run) property tests, not touched here. The green full run used `--testTimeout=60000`.
New backlog items: none.
Blockers / needs from human: none. For the tech-lead: the item's text "Tell your child the PIN you chose" is also shown for a new Grown-up, as the criteria say; it reads oddly there. `docs/admin-guide.md` still quotes "ola_99 can now sign in." (sprint-end docs pass).
Retro note: the property tests that take 5 s or more under load make `npm test` unreliable when several agents share the machine.

## Handoff — tech-lead — ENH-0023, BUG-0048 (review and merge)
Outcome: merged to main as bafa212, both in-test. Deploy staging 52343865005 (smoke 11/11, address count 0) and CI 52343865094: green.
Review: the card gets only id, username and role, never the PIN; the form empties after submit. One status region, text only, always on the page; Close is outside it and gets the focus, and closing moves the focus on. Checked in the DOM and with axe, not with a real screen reader.
Changed at merge: neutral text for a new Grown-up (`card.createdAdmin`, en/nb/fr), with unit and large-text e2e tests; criterion corrected; French string in french-check.md; CHANGELOG and log conflicts resolved (both sides kept).
Tests: lint and typecheck ok; client unit tests 393/393; e2e admin, requests, report, a11y, layout, language on 3 projects: 241 passed, 2 skipped. Branch CI 52341296931 green, 2131 unit tests.
New backlog items: TASK-0067, closed as a duplicate of TASK-0068 (a Fraction bakery test takes 4.2 s of the 5 s limit in CI too).
Blockers / needs from human: none.
Retro note: a background e2e run reported success although no admin spec had run (missing browser build); read the pass count, not the exit status.

## Handoff — developer (dev E) — TASK-0064
Outcome: done, in review.
Changed: branch `chore/TASK-0064-rate-limit-table`, docs/architecture.md section 2: rows added for `d:`, `r:`, `q:` and `f:`. The table now has all 8 keys in rate-limit.ts, each number checked against its policy and the route that counts it. The runbook already agrees, so it is unchanged. No CHANGELOG line (nothing users notice).
Tests: none needed (docs only).
New backlog items: none filed. Proposed bug: redeeming a recovery code clears only the `u:` lock (`src/worker/db/setupCodes.ts`), not the daily `d:` lock, so a grown-up locked for the day who gets a new PIN with a recovery code would still be refused at the next sign-in for up to 24 h. Found by reading the code, not reproduced.
Blockers / needs from human: none.
Retro note: Checking each number at the place it is counted, not only in the policy list, turned up the recovery-code gap.

## Handoff — tech-lead — TASK-0064 (review and merge)
Outcome: done, in-test. Merged to main as 042173b, docs only, so no CI run or staging deploy.
Review: all 8 keys and their numbers match `src/worker/auth/rate-limit.ts`.
Tests: none needed. New backlog items: none. Blockers / needs from human: none.
Retro note: none.

## Handoff — developer (dev C) — ENH-0059
Outcome: done, in-review. Branch `fix/ENH-0059-digital-size` from main 79e67c5.
Changed: `.tt-digital` in `tell-time.css` (`min(3.5rem, 18vw)`, was 1.125rem), `e2e/tell-time.spec.ts`, CHANGELOG.
Tests: lint, typecheck and build green; vitest 2104/2104, scripts 83/83; e2e tell-time + layout + language 219/219 on desktop, mobile and tablet, incl. 320 px / 200 % in en, nb, fr on all levels (font size, one line, inside the box).
Note: with the default 5 s limit, the Fraction bakery test "every level: 10 different valid questions" timed out in both full vitest runs on the shared, busy machine. It passes alone (3.7 s), and the 2104/2104 run used `--testTimeout=30000` on the command line. Nothing in the repo changed for this.
New backlog items: none.
Blockers / needs from human: none.
Retro note: Property tests over many seeds sit close to the 5 s limit; four agents on 4 cores push them over it.

## Handoff — tech-lead — ENH-0059 (review and merge)
Outcome: merged to main as 2b33bd5, in-test. Deploy staging 52347341558 and CI 52347341384: green.
Review: one CSS size plus tests; nothing else in Tell the time changes. CHANGELOG and log conflicts resolved, both sides kept.
Tests on the merge result: lint and typecheck ok; e2e tell-time, layout, language on 3 projects 219/219. Branch CI 52341483608 green.
New backlog items: none. Blockers / needs from human: none.
Retro note: none.

## Handoff — developer (dev E) — BUG-0047
Outcome: done, in review.
Changed: branch `fix/BUG-0047-slip-line`: fraction-bakery.css (`.fb-why__mistake` is `min(1.125rem, 9vw)`), e2e/fraction-bakery.spec.ts, CHANGELOG.
Cause of the missed e2e: not `wrongChoice()`, as the item guessed. The seed picker matched "1/100" with `endsWith` and chose 41/100, which has no slip. It now matches exactly and asserts the slip line; a new test covers every plural slip, both ways, in 3 languages. With main's CSS both fail in en and nb ("hundredths:", "hundredeler:" split); fr passed there too.
Tests: lint, typecheck, build, scripts 83/83 OK. E2e fraction-bakery + game-p-rules + layout, 3 projects: 78 passed, 24 skipped (tests that run in one project only), 0 failed, 0 flaky. Vitest 2104/2104 only with `--testTimeout=60000`: with the default 5 s, two property tests (fractions, patterns) timed out on the loaded machine (load 12-20), and the fractions one did so in all 3 runs. No logic changed; CI should confirm at the default timeout.
New backlog items: none.
Blockers / needs from human: none.
Retro note: A fixed-seed case should assert the exact question it is there for; this one silently tested another fraction.

## Handoff — tech-lead — BUG-0047 (review and merge)
Outcome: merged to main as e440cb3, in-test. Deploy staging 52388779324 and CI 52388779293: green.
Review: one CSS size; unchanged at normal text. The large-text test now picks the right fraction, asserts that the slip line is visible and covers every plural slip in en, nb and fr.
Tests: lint and typecheck ok; e2e fraction-bakery, measure-lab, game-p-rules, layout, tell-time on 3 projects, run on a local tree with ENH-0059, BUG-0047 and ENH-0060 together: 231 passed, 0 failed, 72 skipped (cases that run in one project only). Branch CI 52341533628 green.
New backlog items: none. Blockers / needs from human: none.
Retro note: testing small CSS branches together saved one long e2e run.

## Handoff — developer (dev E) — ENH-0060
Outcome: done, in review.
Changed: branch `fix/ENH-0060-sum-size` (from main aa3e7ae): measure-lab.css (`.ml-equation` is `min(2.25rem, 9vw)`: 36 px on desktop and tablet, 28.8 px at 320 px), e2e/measure-lab.spec.ts, CHANGELOG.
Large text: the longest sum for every pair of units on every level fits at 320/200 in 3 languages. With the old designed size the new tests fail on "165 min = ? h ? min", so the earlier split cannot come back unnoticed.
Tests: lint, typecheck, build OK; vitest 2104/2104 and scripts 91/91 at the default timeout. The first vitest run had one 5 s timeout (fractions property test) while the machine was busy. E2e measure-lab + game-p-rules + layout, 3 projects: 93 passed, 48 skipped (tests that run in one project only), 0 failed, 0 flaky.
New backlog items: none filed. Proposed task: the property test "every level: 10 different valid questions" in fractions.test.ts runs close to vitest's 5 s limit and times out on a busy machine; give it its own limit or fewer seeds.
Blockers / needs from human: none.
Retro note: Running the new test against the old, known-bad size proved that it catches the split.

## Handoff — tech-lead — ENH-0060 (review and merge)
Outcome: merged to main as 52bf486, in-test. Deploy staging 52391376964 and CI 52391376949: green.
Review: one CSS size plus tests; the other lines keep their size, and the longest sums fit at 320 px / 200 % in en, nb and fr.
Tests: the combined e2e run under BUG-0047 (231 passed, 0 failed); the merged code is identical to that tree. Branch CI 52345387814 green.
Also: ENH-0019 (7fa5e72) reviewed and approved; it merges after ENH-0061.
New backlog items: none. Blockers / needs from human: none.
Retro note: none.

## Handoff — devops-engineer — TASK-0065
Outcome: done, in review. Branch `chore/TASK-0065-dependencies`, code 743d6c1, based on main 1ddd90b. One commit per group.
Versions: hono 4.13.26, @types/react 19.3.4, setup-node 7.2.0, wrangler 4.177.0, vitest-plugin 1.13.2, vite-plugin 1.72.4.
setup-node: SHA 8fccf15 checked with `git ls-remote` on actions/setup-node: it is the v7.2.0 tag. CI ran with it.
Added: an `overrides` entry in package.json, because vite-plugin 1.72.4 pins wrangler 4.176.1 and `npm ls` would show two. Now it shows one.
dependabot.yml: majors of @types/node, vite-plugin, vitest and jsdom ignored with `update-types`, which GitHub documents as version updates only. Whether security updates are switched on in the repo settings could not be read.
Dependabot alert 2 (low, hono < 4.13.26, AWS Lambda adapter, which we do not use): fixed by this; it closes once main has it. `npm audit`: 1 low before, 0 now.
Tests: lint, typecheck, build, staging deploy dry run ok; vitest 2133, scripts 91. CI 52389212759 green: e2e 3 shards, 1017 passed, 74 skipped, 1 flaky.
Flaky: tell-time.spec.ts:1406 (tablet) got a 500 from SQLITE_BUSY in the local D1 and passed on retry. `levelUp` posts without the retry from BUG-0014. Not in the 7 CI runs before it, so watch it with the new tools.
Not checked: real staging deploy, smoke and address masking with the new wrangler. That is only possible after the merge.
Dependabot PRs after merge: 11, 9, 5 redundant; 8 replaced in part; 7, 6, 3 postponed. None merged or closed.
New backlog items: TASK-0070 (vite-plugin 2), TASK-0071 (vitest 5). Proposed: retry on 500/503 in `levelUp`.
Blockers / needs from human: none.
Retro note: `npm install pkg@^x` took a newer hono than agreed and npm 10 dropped `libc` fields from the lock file; exact versions with npm 11 did not.

## Handoff — tech-lead — TASK-0065 (review and merge)
Outcome: merged to main as 5c52b75, in-test. Deploy staging 52393512099 and CI 52393512050: running when this was written. Main owner: tech-lead.
Review: the wrangler override is needed and safe: vite-plugin 1.72.4 pins 4.176.1, but its own peer range (^4.176.1) allows 4.177.0, with the same workerd. Development tools only. Lock file: all from registry.npmjs.org with integrity hashes, no new install scripts. setup-node SHA is the v7.2.0 tag. Dependabot ignores version-update majors only, so security updates still come.
Tests on the merge result: npm ci, lint, typecheck, build ok; test:scripts 91/91; one wrangler; npm audit (production) 0. Branch CI 52389212759 green.
Watch: SQLITE_BUSY 500 in tell-time e2e (1 flaky on the branch). One flaky staging smoke on run 52347341558 (ENH-0059): the redirect to /login took over 5 s right after the deploy, passed on retry, not seen in the next two deploys.
New backlog items: TASK-0070, TASK-0071 (from devops). Blockers / needs from human: none.
Retro note: none.

## Handoff — developer — ENH-0061
Outcome: done, in-review. Branch `feat/ENH-0061-lazy-game-texts`, rebased on main 590e0b7.
Changed: `src/apps/{types,check,client}.ts`, new `src/apps/test-i18n.ts`, all 6 games + demo-counter (`manifest.ts`, `i18n/card.json`, title/description out of `en/nb/fr.json`, test import line), `src/client/i18n/**` code, `main.tsx`, `AppHost.tsx`, new `e2e/game-texts.spec.ts`, architecture sections 4-5, CHANGELOG. Outside my row, one setup change each: `HomePage.test.tsx`, `tell-time/logic/explain.test.ts`.
Bundle: index chunk 144.03 -> 127.95 KB gzip (-16.08) on the same main; Worker 110.61 KB gzip.
Tests: lint, typecheck, build green; vitest 2147/2147, scripts 91/91. Final code, 3 projects: game-texts, measure-lab, fraction-bakery, language, layout, admin, csp 324 passed, 72 skipped, 0 failed. Full e2e (1030 passed, 74 skipped, 0 failed) ran before the two rebases, so it is still due at merge.
For ENH-0062 / ENH-0019: a game's manifest imports only `i18n/card.json`; the text files are found by name; game tests import `createI18n` from `src/apps/test-i18n.ts`.
Differs from ADR-0007: each game's texts are three small chunks fetched together (all or nothing), not one chunk. One chunk needs `vite.config.ts` or an extra file per game.
Note: after several e2e runs on one local D1 (802 users) the admin axe specs time out (4 failed, 2 flaky); with a fresh `.wrangler/state` they pass 99/99.
New backlog items: none. Blockers / needs from human: none.
Retro note: `useTranslation().i18n` is a new object on every language change; as a cache key it restarted the game. The existing mid-game switch test caught it.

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
Outcome: merged to main as bafa212, both in-test. Deploy staging 52343865005 and CI 52343865094: running when this was written. Main owner: tech-lead.
Review: the card gets only id, username and role, never the PIN; the form empties after submit. One status region, text only, always on the page; Close is outside it and gets the focus, and closing moves the focus on. Checked in the DOM and with axe, not with a real screen reader.
Changed at merge: neutral text for a new Grown-up (`card.createdAdmin`, en/nb/fr), with unit and large-text e2e tests; criterion corrected; French string in french-check.md; CHANGELOG and log conflicts resolved (both sides kept).
Tests: lint and typecheck ok; client unit tests 393/393; e2e admin, requests, report, a11y, layout, language on 3 projects: 241 passed, 2 skipped. Branch CI 52341296931 green, 2131 unit tests.
New backlog items: TASK-0067. A Fraction bakery test takes 4.2 s of the 5 s limit in CI too.
Blockers / needs from human: none.
Retro note: a background e2e run reported success although no admin spec had run (missing browser build); read the pass count, not the exit status.

## Handoff — developer (dev B) — ENH-0062
Outcome: partial. The game is finished and tested; the lines that wait for ENH-0061 are left (it was not on main yet).
Changed: branch feat/ENH-0062-robot-route, code 5d63924: src/apps/robot-route/**, e2e/robot-route.spec.ts, CHANGELOG, french-check.md.
Tests (game registered locally, not committed): lint, typecheck, build ok; vitest 2183 of 2184, the one failure is a 5 s timeout in fraction-bakery's fractions.test.ts on the busy machine (34 of 34 alone). After the last rebase: unit + dom 1578 of 1578. E2e robot-route.spec.ts on desktop, mobile, tablet: 63 passed, 48 skipped by project; includes 320 px / 200 % on every level in en, nb, fr.
Left when ENH-0061 is on main: (1) move title/description to i18n/card.json, `card` instead of `i18n` in manifest.ts, createI18n from test-i18n in client/App.test.tsx; (2) registry line; (3) game lists in back-to-menu, game-p-rules, mascot specs: they click one option and expect 10 questions, so this game needs its own way to answer; (4) Roll back line in docs/runbook.md; (5) rerun checks, full e2e.
Until (2) the branch's CI e2e is red: its own spec opens a game that is not registered.
New backlog items: none filed. Proposed: check the "N in a row!" pill at 320 px / 200 % in the other games (it overflowed here until this game let it wrap).
Blockers / needs from human: none. Waits for ENH-0061.
Retro note: A test per forged field found that Zod runs superRefine even when a number is out of range; that would have been a 500.

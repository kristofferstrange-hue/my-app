# Sprint 05 — log

## Handoff — tech-lead — ENH-0053, BUG-0037, BUG-0029, TASK-0053, ENH-0047, ENH-0044, ENH-0050
Outcome: done
Changed: merged claude/adoring-heisenberg-w3t7s9 (e1f7d4d) into main; items refined/re-checked; team/sprints/sprint-05/tech-lead-input.md
Tests: none run (team/ files only)
New backlog items: none
Blockers / needs from human: none
Retro note: v0.11.0/v0.11.1 were tagged on team-only commits; caught that paths-ignore alone would have blocked the release guard.

## Handoff — devops-engineer — TASK-0053
Outcome: done (in-review)
Changed: branch `chore/TASK-0053-ci-paths-ignore` — `.github/workflows/ci.yml` (paths-ignore on push + pull_request; workflow_dispatch kept), `.github/workflows/deploy-staging.yml` (paths-ignore on push), `.github/workflows/deploy-production.yml` (guard step now calls the script), new `.github/scripts/ci-paths.mjs` (list + `isIgnored`), new `.github/scripts/release-guard.mjs` (pure `decideRelease` + thin gh/git CLI; `git diff --no-renames` so moving code into docs/ is not "docs-only"), new `scripts/release-guard.test.mjs`, `docs/runbook.md` (new CI section, Staging, Production guard + which commit may be tagged), TASK-0053 → in-review.
Tests: `npm run test:scripts` 69/69 (22 new: YAML-vs-list drift incl. indentation, ignore/never-ignore paths, verdict, own green, team-only → ancestor, code in between → fail, red/cancelled/running CI → fail, red staging → fail, ancestor needs both, 50 found / 51 not found, rename check on a real temp git repo); drift test verified to fail on a mutated YAML. `npm run lint` and `npm run typecheck` pass; PyYAML parses all three workflows. actionlint not run (binary download was refused in this environment). Guard simulated on real history with real Actions run data: v0.11.0 `d74773d` PASS (own runs), v0.11.1 `29fa306` PASS (own runs), `feb9c21` (CHANGELOG/docs/team only, its runs masked) PASS via ancestor `d74773d`, `29fa306` with runs masked FAIL (math src/e2e changed since green `1272088`), v0.10.0/v0.8.0 `973cbc9` FAIL (red CI). No e2e run (no app code touched).
New backlog items: none
Blockers / needs from human: none. No branch protection / required checks on `main` (checked via API), so skipped CI blocks no merge; runbook says not to add required ci.yml checks without an always-running job.
Retro note: masking 29fa306's runs showed a team-only commit pushed together with a code merge only gets runs on the push head — the guard correctly refuses, and real pushes of that shape still run CI because paths-ignore looks at the whole push.

## Handoff — tech-lead — TASK-0053
Outcome: done (review PASS, merged; TASK-0053 → in-test)
Changed: main — squash a10b7c4 (`TASK-0053: CI: skip full CI ...`) + bookkeeping commit; branch kept
Tests: test:scripts 69/69, lint, typecheck pass; `git diff --check` clean; guard CLI probed fail-closed (gh error, bad JSON, no runs, bad --sha); drift test fails on mutated YAML
New backlog items: TASK-0056 (docs/ non-md files skip CI but are prettier-checked; S, value 1)
Blockers / needs from human: none
Retro note: pure decideRelease + fake run list made the guard reviewable in minutes.

## Handoff — developer — BUG-0037, BUG-0029
Outcome: done
Changed: branch fix/BUG-0037-world-trip-wrap; src/apps/world-trip/client/world-trip.css (2x2 grid, anywhere -> break-word + min-width:0/minmax(0,1fr), container-query font caps in narrow name boxes, narrower button side padding), e2e/world-trip.spec.ts (fixed-seed 320/200 suite per level x kind in en/nb/fr incl. result screen; tablet 820 / desktop 1280 2x2 + whole-words suite; local expectButtonsFit with TODO for ENH-0053 helper)
Tests: lint, typecheck green; unit 1394 + scripts 47 pass; build ok; e2e (CI=1, CI fonts, 3 projects) world-trip + layout + language + a11y 123 passed / 3 skipped (wide suite skips on mobile by design); math + pattern-hunt + tell-time 141 passed. New tests fail on the old CSS.
New backlog items: none (suggested below, not filed: only SM/TL file in sprint 05)
Blockers / needs from human: none. Suggest a bug: shared Otto line (.game-mascot__line, src/client/components/mascot/mascot.css) splits words at 320/200 ("Nouvea|u pays" in fr World trip), outside this item's files.
Retro note: probing word em-widths in CI fonts first turned "make it fit" into one rule (font cap = box / longest word).

## Handoff — tech-lead — BUG-0037, BUG-0029
Outcome: done (review PASS, squash-merged to main as 380baf4; both → in-test)
Changed: main — 380baf4 (world-trip.css, e2e/world-trip.spec.ts; CSS comment on where the font cap bites corrected in review) + this bookkeeping commit; BUG-0017 note (Otto line split also in World trip); branch kept
Tests: lint, typecheck pass; unit 1394/1394, scripts 69/69; `git diff --check` clean; e2e (CI=1, CI fonts, desktop/mobile/tablet-chromium) world-trip + layout + language + a11y 123 passed / 3 skipped (wide suite skips on mobile by design). Font-cap probe 320-1280 px x 100/150/200%: caps 40→32.3 px at 320/200, and 20→17.2-19.3 px at 390-430 px / 100% (two narrow columns). CI + Deploy staging checked after push (see SM report).
New backlog items: none
Blockers / needs from human: none. WebKit not available here: World trip 320/200 belongs in the manual WebKit regression pass (cqi needs Safari 16+; older browsers fall back to normal size + break-word).
Retro note: a viewport x text-size probe of computed font sizes took two minutes and corrected a "only at 200%" claim in the CSS comment.

## Handoff — developer — ENH-0053
Outcome: done
Changed: feat/ENH-0053-back-to-menu — AppHost.tsx (+test), apps/types.ts (setRoundInProgress), components/game/BackToMenu.tsx (+test, game.css, index.ts), apps.json en/nb/fr, one useEffect in 4 games (+App tests), demo-counter fixture, e2e/back-to-menu.spec.ts, new e2e/helpers/layout.ts (expectButtonsFit), sprint-03/french-check.md, CHANGELOG
Tests: lint, typecheck, build green; unit 1416/1416 + scripts 47/47; e2e 3 projects CI fonts 631 passed, 11 skipped, 0 failed (new spec 78/78)
New backlog items: none
Blockers / needs from human: none
Retro note: UA max-width of a modal dialog (100% - 2em) ate 64 px at 200% text; the 320/200 whole-words check caught it at once.

## Handoff — tech-lead — ENH-0053
Outcome: done (review PASS, squash-merged to main as 0813aca onto 00d424d after BUG-0037; ENH-0053 → in-test)
Changed: main — 0813aca + this bookkeeping commit; branch kept. Log conflict resolved keeping both sides
Tests: lint, typecheck pass; unit 1416/1416, scripts 69/69; `git diff --check` clean; e2e (CI=1, CI fonts, 3 projects, trace off) 640 passed, 14 skipped, 0 failed
New backlog items: TASK-0057 (world-trip.spec's local expectButtonsFit has an extra span-spill check; fold into shared helper, then drop the copy; not trivial so left as is)
Blockers / needs from human: none
Retro note: the setRoundInProgress seam is documented in types.ts with a copy-paste useEffect; ENH-0044/0050/0047 just add that one effect.

## Handoff — developer — ENH-0047
Outcome: done
Changed: branch feat/ENH-0047-pattern-hunt-detective — src/apps/pattern-hunt/** (logic/patterns.ts, logic/explain.ts, server.ts, manifest.ts, client/App.tsx, client/pattern-hunt.css, i18n en/nb/fr, tests), e2e/pattern-hunt.spec.ts, team/sprints/sprint-03/french-check.md (14 new fr rows), team/backlog/ENH-0047.md
Tests: lint + prettier OK; typecheck OK; unit 92 files / 1425+ tests pass (pattern-hunt 127), scripts 47 pass; build OK; e2e (CI mode, CI fonts, --trace off, port 4313) pattern-hunt 72/72, layout + language + a11y 102/102 on desktop/mobile/tablet
New backlog items: none
Blockers / needs from human: none. Native French check for the new rows (fill "en contour", "cases" in the row labels). Switch to expectButtonsFit after ENH-0053 merges (TODO in the spec); App.tsx will have a small conflict with ENH-0053's setRoundInProgress effect.
Retro note: the fixed-seed seedFor/openSeeded helpers made the 3 langs x (shape2 + 9 gap kinds) x wrong/right matrix cheap to write; widening `c` for shape2 kept the "one index" design from the item.

## Handoff — tech-lead — ENH-0047
Outcome: done (review PASS, squash-merged to main as 2b93d4f onto f43b73d; ENH-0047 → in-test)
Changed: main — 2b93d4f (branch merged with origin/main first: App.tsx auto-merged keeping ENH-0053's setRoundInProgress effect; App.test.tsx, french-check.md, log.md conflicts kept both sides) + this bookkeeping commit; branch kept. Review edits: e2e/pattern-hunt.spec.ts uses shared `expectButtonsFit` (local wrapper keeps count-4 + whole-words), CHANGELOG line, runbook rollback line (level 6 → 5)
Tests: lint, typecheck pass; unit 1447/1447 (93 files), scripts 69/69; `git diff --check` clean; e2e (CI=1, CI fonts, 3 projects, trace off) pattern-hunt + back-to-menu + layout + language + a11y 210/210
New backlog items: none
Blockers / needs from human: none. Native French check of the 14 new rows in sprint-03/french-check.md still open (non-blocking).
Retro note: shape2 `c` is widened only in zod; isValidQuestion re-bounds `c` to 0..1000 for every other kind (unit test covers alt c=2000), so the wider schema opens nothing.

## Handoff — devops-engineer — TASK-0058
Outcome: done (audit complete; verdict NO-GO today, GO after steps A-C in team/reports/public-repo-audit.md). Fixes on branch chore/public-repo-readiness (pushed, not merged; GitHub Actions is blocked by billing, so CI will not run on it).
Changed: branch chore/public-repo-readiness — .github/scripts/cf-deploy.mjs + .github/workflows/_deploy.yml + .github/workflows/admin-access.yml (admin setup/recovery codes are no longer generated while the repo is not private: job summaries and artifacts are public in a public repo; REPO_VISIBILITY from github.event.repository.visibility, fails closed); scripts/admin-code.test.mjs (+7 tests); SECURITY.md (new); docs/runbook.md (public-repo notes + manual recovery fallback); team/SETUP-GUIDE.md and team/sprints/sprint-01/log.md (owner's name and Windows user path scrubbed); team/reports/public-repo-audit.md (findings, licence options, human GitHub steps); backlog TASK-0058, TASK-0059, BUG-0038, note on TASK-0024.
Tests: scripts 76/76 (69 before + 7 new); mutation check (guard disabled) fails 4 of the new tests as expected; eslint + prettier clean on changed files. Secret scan: detect-secrets 1.5.0 over full patch history of all refs (468 commits) + targeted regex searches: 0 real secrets.
New backlog items: TASK-0059 (private delivery of admin codes in a public repo, tech-lead design), BUG-0038 (S3: slow PIN guessing ~10 days for a 4-digit PIN, unlimited username probing via account requests)
Blockers / needs from human: (A) tech-lead merges this branch before the switch; (B) remove leftover kid-*/grown-*/e2e-qa-* users on staging (TASK-0024; PINs are in history, grown-* are staging admins); (C) human accepts that their personal email (152 commits) and a Windows login name stay in public history (no rewrite); then GitHub settings steps 1-8 in the report. Licence choice is the human's (MIT recommended for sharing, none for show-only).
Retro note: the admin-code delivery channel (job summary + artifact) was designed for a private repo; visibility assumptions belong in ADRs so a repo switch triggers a check.

## Handoff — tech-lead — TASK-0058 (review + merge), TASK-0059, BUG-0038 (refined)
Outcome: done. TASK-0058 PASS, squash-merged as 814447b on main (in-test). Added a 4-line runbook pointer: first admin in a public repo = manual path with `--purpose bootstrap`.
Review: guard fails closed (unknown/empty/other visibility = public; GITHUB_ACTIONS-only); deploy exits 0 with status=public-repo so the upload step is skipped; recovery fails; REPO_VISIBILITY via `env:` only; 7 new tests meaningful (my mutation check: guard off -> 4 fail). Grep of whole tree: no personal email, real name or user path left; only the public GitHub username in repo URLs.
Tests (local, on main 56288d4 + TASK-0058, so ENH-0047 included): lint + prettier clean; typecheck clean; vitest 1447/1447; test:scripts 76/76; build OK; e2e CI=1 auth + admin-users + layout x 3 projects: 153 passed / 3 skipped / 0 failed.
CI: NOT run (GitHub Actions billing block). 56288d4 (ENH-0047) and 814447b were merged on local evidence; CI runs once billing is fixed or the repo is public.
New backlog items: none. TASK-0059 ready (M, value 3: RSA-OAEP encrypted code artifact, private key in local .env). BUG-0038 ready (M: d:<username> 10/24h, q:<client> 10/h, q:all 100/24h on USERNAME_TAKEN; Unlock clears both).
Blockers / needs from human: none new (audit steps B and C still stand). TASK-0059 will need the human's go to add one repo variable.
Retro note: the devops mutation check made the guard review fast; visibility assumptions should live in ADRs.

## Handoff — developer — BUG-0038
Outcome: done (in-review). Branch fix/BUG-0038-signin-limits.
Changed: src/worker/auth/rate-limit.ts, routes/auth.ts, routes/admin.ts, db/adminUsers.ts (d:<username> 10/24h/24h lock; q:<client> 10/h + q:all 100/24h on USERNAME_TAKEN, lock checked before lookup; Unlock/PIN reset/rename/delete clear u: and d:; admin list shows the later lock). Reuses login_attempts, no migration (runbook notes rollback is safe). LoginPage/RequestPage: waits > 60 min show "Too many tries today..." / "The request form is taking a break..." (en/nb/fr). CHANGELOG, admin/user guide, runbook, french-check.md.
Tests: lint + prettier clean; typecheck clean; vitest 1487/1487 (new: auth-daily-limit 17, account-requests-probe 14; 2 key-set assertions in auth-rate-limit extended for d:, new tests fail 14/32 without the route fix); test:scripts 76/76; build OK; e2e CI=1, CI fonts, auth + account-requests + admin-users + layout + language + lockout x 3 projects: 220 passed / 5 skipped (by-design skips) / 0 failed.
New backlog items: none (proposed: admin list shows "Locked (1440 min)" for a daily lock; hours would read better, S4).
Blockers / needs from human: none. Risk for tech-lead: q:all is global, so 100 taken-name probes pause the request form for every kid for 24 h (accepted in the refinement; grown-ups can still add accounts).
Retro note: the existing generic login_attempts + policy design made this a no-migration change.

## Handoff — tech-lead — BUG-0038
Outcome: done. Approved and squash-merged to main as f5a21e0; item in-test.
Changed in review: dropped global `q:all` (one person could pause the request form for every kid for 24 h; little gain since login answers the same for unknown names and `d:` caps 10 guesses/day). Kept `q:<client>` 10/h. Added insert-conflict route test (mutation-checked). S4 applied: admin list shows locks over 60 min in hours ("Locked (24 h)", en/nb/fr). Runbook, CHANGELOG, admin guide, french-check updated.
Tests: lint + typecheck clean; vitest 1490/1490; test:scripts 76/76; build OK; e2e CI=1, CI fonts, --trace off, auth + account-requests + admin-users + lockout + layout + language x 3 projects: 220 passed / 5 skipped / 0 failed. CI not run (Actions billing block).
New backlog items: none. Note: `request.restingToday` is kept but unreachable today (no request lock is longer than 60 min).
Blockers / needs from human: none.
Retro note: questioning a refinement-time global limit at review time was cheap because the dev flagged the risk in the handoff.

## Handoff — developer — ENH-0050
Outcome: done (in-review), branch `feat/ENH-0050-world-trip-flags` (main c570a78 merged in).
Changed: new `src/apps/world-trip/data/flags.ts` (45 flags as shapes, 18 simplified emblems), `data/flagLookalikes.ts`, `client/Flag.tsx`, `client/flag.css`; App, logic (questions, explain), server, i18n en/nb/fr, `world-trip.css` (flag option variant only), `e2e/world-trip.spec.ts` (local `expectButtonsFit` kept), CHANGELOG, sprint-03 french-check.
Behaviour: 5 of 10 questions per round are flag questions (both kinds, at least 2 each); LU (L1), MC (L2), SM/VA (L4) get flag questions only; look-alike flags come first among the wrong options. Server: flag kinds accept the 45 codes, capital kinds the 41; anything else gets 400. Flag buttons are named "Flag n"; a wrong pick shows both flags (named by country), a hint and the colours.
Bundle: game chunk +4.65 KB gzip (2936 -> 7587 B); main bundle +25 B (drawings kept out of the registry path). CSP unchanged.
Tests: lint, typecheck, build OK; vitest 1525/1525, test:scripts 76/76; e2e (CI fonts, 3 projects) world-trip + layout + language + a11y + back-to-menu: all passed (desktop 54, mobile 54 + 26, tablet 75; 3 skipped by design), 0 failed. CI not run (Actions billing).
New backlog items: none (proposed: S4 bug, Otto's speech bubble breaks "Nouvea|u pays" mid-word at 320 px / 200 % in fr; shared mascot, not covered by expectWholeWords).
Blockers / needs from human: none. QA: screenshot sheet of the 45 flags for the test report.
Retro note: pinning the page clock and stepping it 2 s per answer made random flag rounds testable and kept XP checks real.

## Handoff — tech-lead — ENH-0050
Outcome: done. Review PASS, squash-merged to main as 7c21562 onto caf68ca; ENH-0050 → in-test. Branch kept.
Changed: main — 7c21562 + this bookkeeping commit. Review edit: Vatican key rings swapped to match their keys. Conflicts (french-check.md, log.md) kept both sides.
Flags: all 45 rendered and checked (colours, stripe order/direction, proportions, Union Jack counterchange, LV vs AT). Emblems recognisable and respectful. Minor and not blocking: HR chequers spill past the shield curve, MD eagle crude, SI stars 5-pointed.
Checked: server refuses codes outside the list, city-states in capital kinds and bad kinds; flag buttons named "Flag n" with no country in the DOM; flag drawings only in the world-trip chunk (7.69 KB gzip), not in index; CSP untouched. Names of ~14 px under the side-by-side flags at 320/200 accepted, because the colour lines repeat both names at full size.
Tests: lint, typecheck clean; vitest 1568/1568; test:scripts 76/76; build OK; `git diff --check` clean; e2e (CI=1, CI fonts, 3 projects, trace off) world-trip + back-to-menu + layout + language + a11y + csp: 183 passed, 3 skipped, 0 failed. GitHub Actions not run (billing).
New backlog items: none (BUG-0017 note: Otto bubble "Nouvea|u" in fr).
Blockers / needs from human: none.
Retro note: rendering the sheet larger (emblems at 260 px) caught a mismatch that the 90 px sheet hid: the Vatican key rings.

## Handoff — developer — ENH-0044
Outcome: done (in-review)
Changed: branch `feat/ENH-0044-fraction-bakery`: new `src/apps/fraction-bakery/**`, a line in `src/apps/registry.ts`, new `e2e/fraction-bakery.spec.ts`, CHANGELOG, French sheet (sprint-03). origin/main c570a78 merged in.
Tests: lint, typecheck and build OK; unit 1491/1491 + scripts 76/76; full e2e on 3 projects with CI fonts: 667 passed, 35 skipped, 0 failed.
New backlog items: none
Blockers / needs from human: none. Deviations from the item (tech-lead to accept): half and compare have 3 answers, not 4; compare is drawn as bars only; "44 x 44" means each picture, not each slice. See the item note.
Retro note: the shared layout helpers and a fixed-seed case table made the "every kind x level" rule cheap to meet. Running each viewport in one project kept e2e time down.

## Handoff — tech-lead — ENH-0044
Outcome: done. Approved and squash-merged to main as e4a9698 (onto c0e9ff3, after ENH-0050); item in-test.
Decisions: all 5 developer deviations accepted (3 answers for half/compare; compare as bars only; 44x44 per picture; extra "both exactly half" compare type; each viewport in one project). Verified server recomputes answers (integer cross-multiplication) and 400s forged/duplicate/out-of-range rounds before any write; setRoundInProgress effect; Otto/sounds/reward XP; text alternatives + stripes/outline; en/nb/fr parity; fixed-seed 320/200, 820, 1280 per kind x shape x level; fraction maths and explanations correct.
Tests (local, on the merge): lint + prettier clean; typecheck clean; vitest 1612/1612; test:scripts 76/76; build OK; full e2e CI=1, CI fonts, --trace off, 3 projects: 682 passed / 32 skipped / 0 failed. CI not run (Actions billing block). Conflicts (CHANGELOG, french-check, log) kept both sides.
New backlog items: BUG-0039 (S4: server accepts a compare question twice in reverse order).
Blockers / needs from human: none.
Retro note: the fixed-seed case table made "every kind x level" quick to verify; waiting for ENH-0050 cost one aborted e2e run.

## Handoff — devops-engineer — first CI on public repo (TASK-0058 check), TASK-0060
Outcome: done (verification); one gap found and documented.
Changed: main — docs/runbook.md ("Do not re-run old runs" note under Create the first admin), team/backlog TASK-0060. Prose only, so no CI/deploy run.
Tests: CI 48420906598 on a8ae581 green (lint/typecheck/unit/build/audit; e2e 682 passed, 32 skipped, 0 failed). Deploy staging 48420906661 green: deploy OK, smoke 11/11 incl. /api/health version == a8ae581 (EXPECTED_VERSION check). Dependabot #10 minimatch (ac17d52) CI green on push + PR.
Finding: the staging run was a re-run (attempt 2) of a pre-public push, so the admin-code step logged REPO_VISIBILITY: private; the public guard was NOT exercised. Staging has 2 admins, so no code was made, no artifact. Re-runs reuse the old event payload: filed TASK-0060 (read live visibility). Until fixed, start new runs, never re-run pre-2026-12-15 deploy/admin-access runs.
New backlog items: TASK-0060.
Blockers / needs from human: none.
Retro note: "re-run" is not the same as "new run" for anything that reads github.event; verify the env block in logs, not just the green tick.

## Handoff — devops-engineer — TASK-0060
Outcome: done (in-review on branch chore/TASK-0060-live-visibility; not merged).
Changed: .github/workflows/_deploy.yml and admin-access.yml (new step "Read live repository visibility": `gh api repos/$GITHUB_REPOSITORY --jq .visibility` with GH_TOKEN = job token, value whitelisted to public|private|internal else '', passed as REPO_VISIBILITY_LIVE; no `${{ }}` in run scripts; permissions unchanged, `contents: read`); .github/scripts/cf-deploy.mjs (code only if REPO_VISIBILITY_LIVE AND REPO_VISIBILITY are private/internal; summary shows both); scripts/admin-code.test.mjs; docs/runbook.md (guard explained; "prefer a new run" kept as defence in depth); team/backlog TASK-0060.
Tests: test:scripts 82/82 (admin-code 53/53, incl. new: live public + event private, live missing/empty, recovery with live public, live private + event public, both private → created, static step check). Mutation: old cf-deploy.mjs → 3 fail; old workflows → 2 fail. lint + prettier clean, typecheck clean. Workflow not exercised in Actions yet (no run started).
New backlog items: none.
Blockers / needs from human: none.
Retro note: putting the API call in its own step keeps the job token out of the step that holds Cloudflare secrets, and a value whitelist removes any GITHUB_OUTPUT injection risk.

## Handoff — qa-engineer — RC v0.12.0 (a8ae581): ENH-0053, ENH-0044, ENH-0050, ENH-0047, BUG-0037, BUG-0029, BUG-0038, TASK-0053, TASK-0058
Outcome: done. Verdict **GO** for `a8ae581` as v0.12.0 (no open S1/S2). All 9 in-test items pass and are done. Report: team/test-reports/2026-12-09-sprint-05-rc.md (with the 45-flag sheet). Deploy precondition: the release guard fails closed on a8ae581 until CI + Deploy staging run green on it (Actions still billing-blocked on 2026-12-15, repo still private).
Changed: branch `qa/sprint-05-rc`: test report + 2 flag sheet PNGs (team/test-reports/assets/), backlog notes/status, this log entry. No code changed.
Tests: local CI=1 build of a8ae581, CI fonts. Lint, typecheck, vitest 1612/1612, test:scripts 76/76, backlog unittest OK, build OK; e2e 3 projects (+local-d1, zero-admin) 682 passed / 32 skipped / 0 failed / 0 flaky in 16.7 min. QA probes (not committed): sweep of 5 games x 5 sizes x en/nb/fr, back-to-menu in 5 games x 3 languages, BUG-0038 limits on the real stack, overlap check, rollback A (a8ae581) / B (v0.11.1 over the same D1): all green. No new migrations; rollback safe.
New backlog items: BUG-0040 (S4 flag emblems), BUG-0041 (S3 reward notice sideways scroll at 320-375/200, pre-existing), ENH-0054 (v2 error-screen back button asks first). Notes on BUG-0017, BUG-0022, BUG-0030.
Blockers / needs from human: GitHub Actions billing (or making the repo public) so CI + staging can run on a8ae581 before the v0.12.0 tag can deploy.
Retro note: a scan that names BOTH overlapping buttons would have shown at once that all overlaps were the sticky Got it button; and probes in e2e/ break an older release's tsc -b, so keep them outside until needed.

## Handoff — tech-lead — TASK-0060, qa/sprint-05-rc, Dependabot #10
Outcome: done. main d714096 → 6f29b22 in one push: 633e8d2 TASK-0060 squash (review passed), e8b8dc7 merge qa/sprint-05-rc (log conflict: kept both; RC report addendum added), 6f29b22 minimatch 11.0.9 → 11.0.13 (cherry-pick of ac17d52).
Tests: local: npm ci, test:scripts 82/82, lint + prettier, typecheck, vitest 1612/1612, build, `git diff --check` clean. Deploy staging 49537109371 green (smoke 11/11; live visibility 'public'; admin code not generated; 0 artifacts). CI 49537109420: attempt 1 E2E cancelled at the 20-min job timeout with 682 passed/0 failed; attempt 2 green (682 passed).
New backlog items: TASK-0061 (e2e job at the 20-min timeout limit). TASK-0060 → done (verified from the run log).
Blockers / needs from human: none. Staging now has no admin, so QA needs the runbook's local bootstrap path to get an admin.
Retro note: the e2e suite is at 18-19 of its 20 minutes, so the next spec added will turn CI red. Fix this before adding more specs.

## Handoff — devops-engineer — v0.12.0 production release + bookkeeping
Outcome: done. Deploy production run 49567946607 (tag v0.12.0 → `6f29b22`) green. Release guard used the commit's own runs (CI on `6f29b22` green on attempt 2 + staging green; no ancestor). D1 "No migrations to apply" (14:52:34 UTC); restore point 2026-12-15T14:52:33Z. Worker `skillquest` version `f6f9237b-32ac-4dc1-bee1-a332eddefdc2` deployed 14:52:44 UTC; PIN_PEPPER kept. Live visibility step printed 'public'; admin-code step generated no code and no artifact. Production URL: https://skillquest.eikeli.workers.dev. Staging URL unchanged (skillquest-staging).
Changed: main fast-forwarded to 280c45e (chore/sprint-05-tl-bookkeeping), then one bookkeeping commit: CHANGELOG [Unreleased] → [0.12.0] - 2026-12-15, runbook Release history row v0.12.0, "Released to production in v0.12.0" notes on ENH-0053, ENH-0044, ENH-0050, ENH-0047, BUG-0037, BUG-0029, BUG-0038, TASK-0053, TASK-0058, TASK-0060, this entry.
Tests: smoke 11/11 in mcr.microsoft.com/playwright:v1.65.1-noble (job 152627080924) incl. /api/health = 6f29b22 (EXPECTED_VERSION). Unit/script tests in the deploy job green.
New backlog items: none.
Blockers / needs from human: none.
Retro note: the CHANGELOG [0.12.0] section has no lines for BUG-0037, BUG-0029, TASK-0053, TASK-0058, TASK-0060 (only ENH-0053/0044/0050/0047 and BUG-0038); the tech writer should add them when they work on v0.12.0 release notes.

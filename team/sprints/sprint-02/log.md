# Sprint 02 — log

## Handoff — tech-lead — ENH-0031, BUG-0010, ENH-0011, ENH-0012, ENH-0030, TASK-0038 (refinement + wording check)
Outcome: done (TASK-0038 partial: waiting for the stakeholder's answer)
Changed: team/backlog/ENH-0031.md, BUG-0010.md, ENH-0030.md (new → ready, full AC); ENH-0011.md, ENH-0012.md (AC rewritten against the prototype, still ready); ENH-0027.md (dependency note); TASK-0038.md (findings, in-progress); this log. No code touched.
Tests: none (backlog and docs only)
New backlog items: none
Blockers / needs from human: one question on TASK-0038 (Norwegian at level 5), see the line below; nothing else blocks work.
- Question for the stakeholder: "At the hardest clock level the game says every single minute in Norwegian. Which sounds right to kids? (a) 3:16 'fjorten på halv fire' or 'seksten over tre'; (b) 3:01 'ett minutt over tre' or 'ett over tre', and should times like 3:07 be 'sju over tre' or 'sju minutter over tre'?" Until we hear back we keep today's wording; it is understandable and only shows at level 5.
Notes for SM:
- ENH-0012 decision: levels stay "8 of 10 moves you up" (as in production today) instead of an XP table; XP is the score.
- ENH-0027 edits src/apps/tell-time/client/App.tsx (Tell the time track). Run it after ENH-0012 on that track, not in parallel with it.
- ENH-0030 touches the shared header CSS and the game feedback, so schedule it after BUG-0010/BUG-0006 and ENH-0027.
- .claude/agents/tech-writer.md (line 20) still names `team/sprints/sprint-NN/release-notes.md`; the team now uses `docs/release-notes/sprint-NN.md`. Not edited (.claude/ is off-limits); needs a human or SM change.
Retro note: The prototype handoff listing what was actually built made the AC re-check fast; no Språkrådet guidance exists on spoken clock times, so the native-speaker question has to go to the stakeholder.

## Handoff — developer — ENH-0022, ENH-0028
Outcome: done (in-review on `feat/ENH-0022-0028-otto`)
Changed:
- new `src/client/components/mascot/` (`Mascot.tsx`, `Otto.tsx`, `MascotGreeting.tsx`, `mascot.css`, `index.ts`, `Mascot.test.tsx`)
- new `mascot` i18n namespace (`src/client/i18n/{en,nb}/mascot.json`), registered in `resources.ts` (appended only)
- `src/client/pages/LoginPage.tsx` (+ test), `src/client/pages/HomePage.tsx` greeting (+ test)
- new `e2e/mascot.spec.ts`
- greeting text assertions updated Hello -> Ahoy / Hei -> Ohoi (AC: Otto replaces the hello line) in
  `App.test.tsx`, `AdminPage.test.tsx`, `SetupPage.test.tsx`, `LanguagePicker.test.tsx` and
  `e2e/{admin-users,auth,home,language,setup}.spec.ts`: one string per line, nothing weakened
Tests: eslint + prettier clean; tsc clean; vitest 692/692 pass (49 files); build ok; e2e (CI=1,
desktop/mobile/tablet) 290 passed, 19 skipped, 0 failed, including axe on /login (wrong PIN) and /
and the CSP spec. Bundle vs main: JS +2.26 kB gzip, CSS +0.35 kB gzip.
New backlog items: none
Blockers / needs from human: none
Doc changes needed:
- `docs/development.md`: new "Using the mascot" section (ENH-0022 AC): `<Mascot mood size label animate />`,
  moods idle / cheer (success) / help (mistakes, errors) / wave (greetings), aliases happy/think,
  sizes s 48 / m 96 / l 160 / px, decorative by default vs `label`, reduced motion, `MascotGreeting`,
  import path for learning apps.
- `docs/architecture.md`: namespace table, add `mascot` (name, `label.<mood>`, `greeting.login|home`);
  note that `common:hello.title` is no longer shown on the home page.
- `docs/user-guide.md`: "Hello, ola_99!" becomes "Ahoy, ola_99!"; mention Otto on sign-in and home.
- `CHANGELOG` / release notes: Otto the mascot on sign-in and home.
Notes for review: the overlap of the language buttons with the heading and the squeezed game card at
200% text are BUG-0006/BUG-0007 (another branch); Otto's own layout has an e2e no-overlap check.
`common:hello.title` is now unused but kept (shared catalog, append-only rule).
Retro note: the reserved hero column and the concept SVGs made this quick; the greeting text was
asserted in 10 files, so a shared test constant would have made the wording change a one-line edit.

## Handoff — developer — ENH-0031, ENH-0013
Outcome: done (both `in-review` on `feat/ENH-0031-0013-levels-and-why`)
Changed:
- ENH-0031: `src/apps/tell-time/logic/questions.ts` (`MAX_PLAYABLE_LEVEL` 3 → 5; `server.ts`
  `MAX_LEVEL` follows it, so a good round goes 3 → 4 → 5 and 5 stays 5), tests in
  `logic/questions.test.ts` and `server.test.ts`. Filled in the item's AC (`team/backlog/ENH-0031.md`).
- ENH-0013: new `logic/explain.ts` (pure rule picker + hand positions), new
  `client/Explanation.tsx` ("How to read it" / "Slik leser du klokka", with a `mascot` prop
  rendered in `[data-slot="mascot"]`; `App.tsx` `EXPLANATION_MASCOT = null` is the hook for
  ENH-0027), `client/AnalogClock.tsx` `highlight` prop (glow + "hour"/"minutes", "time"/"minutter"
  written on the hands), `client/App.tsx` (only after a wrong pick, inside the `role="status"`
  region with `aria-live="polite"`; Next becomes "Got it" / "Skjønner!", which gets focus and
  never auto-advances), `client/tell-time.css`, `i18n/en.json` + `nb.json` (`why.*`,
  `clock.hourHand/minuteHand`, plural `_one/_other`).
- `e2e/tell-time.spec.ts`: wrong answer shows the explanation and labelled hands, right answers
  don't, "Skjønner!" focused; on a phone: wrong answer by keyboard, Got it ≥ 44 px, no horizontal
  scroll, axe clean; new "level 4 to 5" test (fresh kid via admin API, level 4 set in the local
  D1, 5-minute times only, 10/10 → "Nytt nivå! Du er nå på nivå 5.", card "Nivå 5"; local only,
  the kid is deleted after).
Tests: eslint + prettier clean; tsc clean; vitest 698/698 (49 files) + scripts 40/40; build OK;
e2e `CI=1` on the build (desktop, mobile, tablet): 265 passed, 19 skipped, 1 flaky
(`admin-users` "taken username" on mobile: admin login failed in the setup-spec window, BUG-0004;
passed on retry). tell-time spec alone: 9/9.
Doc changes needed (I don't own these files; for the tech-writer or tech-lead, same merge):
- `docs/architecture.md` §4 tell-time: "Levels 1 to 3 are playable (`MAX_PLAYABLE_LEVEL = 3`)"
  → levels 1 to 5 (`= 5`); `applyResult` "capped at 3" → "capped at 5"; feedback paragraph: add the
  wrong-answer explanation (`logic/explain.ts` categories, `Explanation.tsx`, `AnalogClock`
  `highlight`, "Got it", `aria-live="polite"`, mascot slot); drop "levels 4 and 5 in play" and
  ENH-0013 from "Planned".
- `docs/user-guide.md`: line 7 "(levels 1 to 3)" → 1 to 5; "Play Tell the time" step for a wrong
  answer: the clock labels its hands, "How to read it" explains, tap **Got it** (nb **Skjønner!**);
  level table: add 4 (every 5 minutes, "twenty-five past three" / "fem på halv fire") and 5 (any
  minute, "seven minutes past three" / "sju over tre"); line 246 "Level 3 is the highest level for
  now…" → "Level 5 is the highest level."; line 251 "Later levels will also practise…" → now.
- `docs/testing.md`: tell-time section: add `logic/explain.test.ts` and the e2e "level 4 to 5"
  test (needs the admin API and the local D1, so local only).
- `CHANGELOG.md` [Unreleased] Added: "Tell the time: levels 4 (every five minutes) and 5 (any
  minute) (ENH-0031)" and "Tell the time: after a wrong answer the clock labels its hands and
  explains how to read the time; tap Got it to go on (ENH-0013)".
New backlog items: none (not filed, per brief). Proposed: the language buttons overlap the game
title at 375 px are already BUG-0010; nothing new.
Blockers / needs from human: none. TASK-0038 (native-speaker check) should also look at the new
nb explanation sentences in `src/apps/tell-time/i18n/nb.json` `why.*`.
Retro note: the generator and wording were ready for levels 4–5, so ENH-0031 was a one-line cap
change plus tests; making a fresh kid per test kept the level-up e2e safe from other specs that
play on the shared learner.

## Handoff — tech-writer — ENH-0031, ENH-0013 (docs)
Outcome: done (branch `docs/ENH-0031-0013`, to merge with `feat/ENH-0031-0013-levels-and-why`)
Changed: `docs/architecture.md` §4 (levels 1 to 5, `MAX_PLAYABLE_LEVEL = 5`, capped at 5,
wrong-answer explanation: `logic/explain.ts`, `Explanation.tsx`, `AnalogClock` `highlight`,
Got it, `aria-live="polite"`, mascot slot; Planned list trimmed); `docs/user-guide.md` (status
line, new "If you picked a wrong answer" step, levels 4 and 5 in the table, "Level 5 is the
highest level", nb tip and button names); `docs/testing.md` §2.5 (unit/component tests and the
e2e cases, incl. the local-only "level 4 to 5" test); `CHANGELOG.md` [Unreleased] Added (2 lines).
Tests: docs only; facts checked against the code branch (questions.ts, server.ts, explain.ts,
Explanation.tsx, AnalogClock.tsx, App.tsx, en/nb.json, e2e/tell-time.spec.ts, test names).
New backlog items: none (per brief).
Blockers / needs from human: none. Merge note: this block and the developer's both append to
this log, so the tech-lead may need to keep both when merging.
Retro note: the developer's per-file doc list made this fast; every claim was still checked in the code.

## Handoff — tech-writer — ENH-0022, ENH-0028 (docs)
Outcome: done (branch `docs/ENH-0022-0028-otto`, based on `docs/ENH-0031-0013`; to merge with
`feat/ENH-0022-0028-otto`)
Changed: `docs/development.md` (new "Using the mascot": import path incl. learning apps, props
table, when to use each mood and the `happy`/`think` aliases, sizes, decorative vs `label`,
reduced motion, `MascotGreeting`; `mascot` added to the core namespace list);
`docs/architecture.md` §5 (`mascot` namespace row; `common:hello.title` no longer shown);
`docs/user-guide.md` (Otto on the sign-in page, "Ahoy, ola_99!", Otto's "help" mood after an
error, Otto on the home page); `CHANGELOG.md` [Unreleased] Added (ENH-0022, ENH-0028).
Tests: docs only; facts checked against `Mascot.tsx`, `MascotGreeting.tsx`, `index.ts`,
`mascot.css`, `{en,nb}/mascot.json`, `LoginPage.tsx`, `HomePage.tsx`, `resources.ts`.
New backlog items: none (per brief).
Blockers / needs from human: none. Not done (not in brief): `docs/testing.md` has no entry yet for
`Mascot.test.tsx` and `e2e/mascot.spec.ts`; QA or a follow-up should add it.
Retro note: stacking the docs branch on the previous one avoided CHANGELOG and log conflicts.

## Handoff — developer — BUG-0010, BUG-0006, BUG-0007, BUG-0009, ENH-0026
Outcome: done (all five in-review)
Changed:
- `fix/BUG-0010-0006-0007-phone-layout` (rebased on main 7b9f468): `src/client/styles.css`, `src/client/components/admin/admin.css`, `src/client/components/home/home.css` (app-card block and `.home__brand` only), `src/client/components/language/language.css`, new `e2e/layout.spec.ts`. The language buttons are now in normal flow (a wrapping row at the top of each page) instead of absolutely positioned. Large-text reflow fixes: buttons, inputs, fieldsets, admin columns, user cards, app card (container query), and a screen-width cap on the page h1's minimum size.
- `fix/BUG-0009-ENH-0026-session-new`: `src/client/api.ts` (+ `api.test.ts`), `session.tsx`, `App.tsx` (+ tests), `AdminPage.tsx`, `NewUserForm.tsx`, `styles.css` (appended `.session-ended*`), `src/apps/types.ts` (`AppSummaryEntry`), `src/worker/routes/apps.ts` (+ tests), `src/client/components/home/apps.ts` (+ tests), `HomePage.test.tsx` (fixtures + one test), new `e2e/session-ended.spec.ts` and `e2e/home-new.spec.ts`, `docs/architecture.md`, `docs/user-guide.md`. No migration: "played" comes from the existing `app_progress` row.
Tests:
- Layout branch: eslint and prettier clean, tsc clean, vitest 676/676, script tests 40/40, build OK. e2e (CI=1, desktop+mobile+tablet) 281 passed, 19 skipped (existing skips), 0 failed. The new spec fails 6/6 on old main and passes 18/18 on the branch (320/375 px x 100%/200% text, en+nb).
- Session/new branch: eslint and prettier clean, tsc clean, vitest 695/695, script tests 40/40, build OK. e2e 274 passed, 19 skipped, 1 failed. That failure was my own new wrong-PIN check: a fixed username got locked out across runs. Fixed with a unique username, then the new specs passed 24/24 with `--repeat-each=2`. Mutation check: switching off the 401 hook fails 7 unit tests.
New backlog items: none
Blockers / needs from human: none
Review points for tech-lead:
- Desktop: the game page header is as before to within about 16 px. On `/` and `/admin` at desktop width, the language buttons now sit at the right edge of the 64rem content column, not the window edge, because they are in normal flow. Before/after shots are `s2-layout-desktop-*-{before,after}.png` in the developer scratchpad.
- At 320 px with 200% text, long single words such as "(bokmål)" may break mid-word (`overflow-wrap: anywhere`) rather than scroll sideways.
- The session-ended message reuses `errors.AUTH_REQUIRED` ("Please sign in first." / "Du må logge inn først."), as the AC asks. No locale keys were added.
- `e2e/home-new.spec.ts` posts a Tell the time result `{answers:[{h,m,chosen,ms}]}`. If ENH-0011 or ENH-0012 change that schema, update this spec.
- Merge note: both branches touch `src/client/styles.css` (layout edits in the middle, session styles appended at the end). `home.css` is also near the Otto track's hero area. Expect at most trivial conflicts.
Docs needed:
- Already in the branch: `docs/architecture.md` (§2 `GET /api/apps` contract; source tree notes for `api.ts` and `session.tsx`) and the `docs/user-guide.md` "New!" sentence.
- Still to do (tech-writer): user guide, one sentence that the app returns to sign-in with "Please sign in first." when the session ends; CHANGELOG entries for all five items; `docs/testing.md`, list `layout.spec.ts`, `session-ended.spec.ts` and `home-new.spec.ts`, and the `LAYOUT_SCREENSHOT_DIR` option.
Retro note: Reproducing at 320 px with an element-overflow probe found the real culprits fast. Mobile emulation lets `innerWidth` grow past the viewport, so overflow checks must compare against the set width.

## Handoff — tech-lead — ENH-0031, ENH-0013 (review + merge)
Outcome: partial (ENH-0013 merged and `in-test`; ENH-0031 merged but back to `in-progress` for 2 AC gaps)
Changed: main `9d53526` (code squash of `feat/ENH-0031-0013-levels-and-why`, plus review test
`src/apps/tell-time/logic/explain.property.test.ts`), `8bd73fa` (docs squash of
`docs/ENH-0031-0013`, plus one `docs/testing.md` line for the property test), `0c2c5cf`
(backlog notes/statuses). Both branches deleted on origin. Rebase conflicts in
`team/backlog/ENH-0031.md` and this log: both sides kept (refined AC from main, developer log lines).
Tests: lint, prettier, tsc clean; vitest 718/718 (51 files), scripts 40/40; build OK; e2e `CI=1`
(E2E_PORT=4344, own registry) desktop+mobile+tablet on the merged tree: 293 passed, 19 skipped,
0 failed, 0 flaky. GitHub CI and Deploy staging green on `0c2c5cf`.
Review: explain.ts correct for all 720 times in en and nb (property test reads rule and count back
from `timeInWords` and checks each hand against `handAngles`; two mutations caught). Explanation
only after a wrong pick. Live region: persistent `role="status"` + `aria-live="polite"`, cleared
between questions, hand words `aria-hidden`, Got it focused and 48 px. Server `MAX_LEVEL` 5,
recount from answers intact. Level 4->5 e2e is local only (`isLocalTarget` skip + `assertLocal`
in local-d1), kid deleted after, 0 leftover rows checked; cannot write to staging.
ENH-0031 gaps (the branch was cut from the earlier draft of the item): level-5 wrong options lack
"nearest five" (3:17 -> 3:15/3:20) and "one tick off" (3:17 -> 3:16/3:18); no 375 px check for the
longest wordings. Details in the ENH-0031 log.
New backlog items: none. Proposed: none beyond the ENH-0031 rework.
Blockers / needs from human: none.
Retro note: the developer started on ENH-0031 four minutes before its refinement landed, so code
and AC drifted; assign an item only after it is `ready` on main.

## Handoff — tech-lead — ENH-0022, ENH-0028 (review + merge)
Outcome: done (both `in-test`)
Changed: main `fb5df62` (squash of `feat/ENH-0022-0028-otto`; sprint-log conflict resolved by keeping both sides),
main `c5a6c7c` (docs: only the Otto commit `da3b30e` from `docs/ENH-0022-0028-otto`; its base was already on main as
`8bd73fa`), this status/handoff commit. Both branches deleted on origin. ENH-0022/0028 backlog notes.
Tests: lint + prettier clean; build + tsc clean; vitest 692/692; e2e CI=1 (desktop/mobile/tablet, port 4355)
289 passed, 19 skipped, 1 flaky (admin-users.spec.ts:239 "taken username", mobile, passed on retry; unrelated).
Branch CI green on `ce9e734`. CI and Deploy staging green on main `fb5df62`.
Review: CSP ok (inline SVG, no `style` attributes, no requests); decorative by default (`aria-hidden`,
`focusable=false`), `label` gives `role="img"` + translated name; axe on /login (wrong PIN) and / pass;
reduced motion via a live `matchMedia` hook plus a CSS safety net; bundle +2.3 kB JS / +0.35 kB CSS gzip
(limit ~10 kB). API fits ENH-0027: `import { Mascot } from '../../../client/components/mascot'`,
`<Mascot mood={right ? 'cheer' : 'help'} />`. The 10 test files with Hello->Ahoy / Hei->Ohoi are exact
one-for-one swaps the AC needs; accepted.
Decision: the sign-in intro line ("Welcome! Sign in to start your learning adventure.") stays for now. It
is checked by the post-deploy smoke spec, `e2e/i18n.spec.ts` and `App.test.tsx`, and the docs describe the
page with it. Dropping it is a separate S follow-up (proposal 1).
New backlog items: none (per brief). Proposals for the SM/tech-lead to file:
1. enh S: drop the duplicate intro line on /login now that Otto greets. Touches `LoginPage.tsx`,
   `e2e/smoke/login-page.spec.ts` (intro -> "Sign in to set sail" / "Logg inn og sett seil"),
   `e2e/i18n.spec.ts`, `App.test.tsx`, `docs/user-guide.md`. Keep `auth:login.intro` in the catalog.
2. task S: shared test constants for the greeting strings (10 files assert them today).
3. task S: local `CI=1` e2e on a fresh worktree fails with 500s (PIN_PEPPER missing) because `vite preview`
   needs `.dev.vars` at build time. Run `scripts/ensure-dev-vars.mjs` in the CI branch of the Playwright
   `webServer` command, or document it in `docs/testing.md`.
4. bug S4: `e2e/admin-users.spec.ts:239` (taken username, mobile) is flaky locally.
5. task S: `docs/testing.md` entries for `Mascot.test.tsx` and `e2e/mascot.spec.ts` (tech-writer note).
Blockers / needs from human: none
Retro note: stacking the docs branch on another branch meant a plain squash conflicted after the base had been
squash-merged. Cherry-picking only the branch's own commit fixed it. Next time, base writer branches on main.

## Handoff — tech-lead — ENH-0032, ENH-0012, ENH-0031, ENH-0033 (refinement)
Outcome: done (ENH-0032 `ready`, M; ENH-0012 re-cut, still `ready` M; ENH-0033 new, `ready` M, unplanned)
Changed: `team/backlog/ENH-0032.md` (design, rationale, AC, technical/test notes, release hold),
`team/backlog/ENH-0012.md` (level rules moved out; "Level moments" AC, what's-next line uses the
ENH-0032 rule, constants imported from `logic/levels.ts`), `team/backlog/ENH-0031.md` (release
hold note), `team/backlog/ENH-0033.md` (new). Team files only, no code.
Design: up = 9-10 right two rounds in a row; down = 0-5 right two rounds in a row, never below 1,
kind line, XP never lost; 6-8 = stay. Tricky times per kid in `app_progress.data` (no D1
migration; app version 1 -> 2 + `migrate`): wrong -> re-asked next round, after a right answer a
round's gap, learned after 2 right in different rounds (3 if the mistake was rushed < 2 s), max 3
per round, only if it fits the level, list capped at 20. < 300 ms never counts. Nudge "Take your
time" after the 2nd rushed mistake in a round; tag "Let's try this one again"; result screen
"Let's practise these again" + "You learned N tricky times!". Server builds the list from the
answers only.
Release hold: next production release of tell-time must include ENH-0032 (noted in ENH-0031 and
ENH-0032). Build order: ENH-0031 gaps -> ENH-0032 -> ENH-0012.
Tests: none run (refinement only). Main CI check: the BUG-0007 run on `5d61352` was cancelled
(superseded); run 46311487131 on `87d34c3` (same code) is still red: lint/unit/build pass, e2e
322 passed, 19 skipped, 1 failed: `e2e/layout.spec.ts:128` [mobile-chromium] "signed out: /login
and /setup (nb)" now fails on **/setup** (nb, 320 px, 200% text: scrollWidth 337 > 320), failed on
retry too. /login passes. Not fixed here (owned by the other tech-lead).
New backlog items: ENH-0033 (practice my tricky times + try again; stretch candidate).
Blockers / needs from human: none.
Retro note: having the plug-in contract's `version` + `migrate` already in place meant the new
per-kid data needed no database change.

Addendum (tech-lead, ENH-0022/0028): CI is red on main head `87d34c3` (Deploy staging green). The only failure is
`e2e/layout.spec.ts:128` "signed out: /login and /setup (nb)" on mobile-chromium: /setup at 320 px with 200% text is
337 px wide. It has failed since `008310f` (BUG-0006/0007/0010 layout spec). It is not from the Otto merges: CI was green on
`fb5df62` and `0c2c5cf`, and /setup has no mascot. Owner: the BUG-0007 track.

## Handoff — tech-writer — BUG-0010, BUG-0006, BUG-0007, BUG-0009, ENH-0026 (+ ENH-0022/0028 test docs)
Outcome: done
Changed: branch `docs/sprint02-fixes` (from origin/main 0c2c5cf):
- `docs/user-guide.md`: new "If you are signed out while you play" under Sign in ("Please sign in first." / "Du må logge inn først.").
- `CHANGELOG.md` [Unreleased]: Changed ENH-0026; Fixed BUG-0010, BUG-0006, BUG-0007, BUG-0009.
- `docs/testing.md`: §2.7 ENH-0026 bullet; new §2.8 Session end, §2.9 Phone layout and large text, §2.10 Otto; `LAYOUT_SCREENSHOT_DIR` row in the variables table; `home-new`, `session-ended`, `layout` and `mascot` specs in the harness layout.
Tests: docs only. Prettier check on the three docs passes. Facts checked against `e2e/layout.spec.ts` (fix/BUG-0010-0006-0007-phone-layout), `e2e/session-ended.spec.ts`, `e2e/home-new.spec.ts`, `api.test.ts`, `App.test.tsx`, `src/worker/routes/apps.test.ts` (fix/BUG-0009-ENH-0026-session-new), `Mascot.test.tsx` and `e2e/mascot.spec.ts` (main), and the en/nb `errors.AUTH_REQUIRED` strings.
New backlog items: none (per brief).
Blockers / needs from human: none. Merge notes: `docs/ENH-0031-0013` and `docs/ENH-0022-0028-otto` also edit CHANGELOG [Unreleased] and testing.md. New testing.md sections are numbered 2.8 to 2.10; renumber if another branch adds a 2.8. The "New!" user-guide sentence is on the session branch, not here. This block and the developer's both append to this log.
Retro note: the developer's "docs needed" list plus the spec header comments made this quick; `e2e/tell-time.spec.ts` is still missing from the testing.md harness layout (left for the ENH-0031 docs branch).

## Handoff — tech-lead — BUG-0010, BUG-0006, BUG-0007, BUG-0009, ENH-0026 (review + merge)
Outcome: done (all five in-test)
Changed: squash-merged to `main`: `83c887b` (fix/BUG-0010-0006-0007-phone-layout), `008310f`
(fix/BUG-0009-ENH-0026-session-new, plus `App.test.tsx` "signing in again" updated to the Otto
greeting "Ahoy, ola!"), docs/sprint02-fixes in the commit that adds this block. Two CI-only
follow-ups on main for BUG-0007: `5d61352` (`.login__intro` wraps "læringseventyret") and
`3fc0a7f` (`.field label`/hint/error wrap "Oppsettkode"). Both fix branches deleted.
Tests: lint, prettier, tsc clean; vitest 737/737; script tests 40/40; build OK. Full e2e (CI=1,
3 projects) on both merges combined with Otto and ENH-0031: 323 passed, 19 skipped, 0 failed.
GitHub CI on Linux then failed `layout.spec.ts` "signed out (nb)" at 320 px/200% twice (Linux
fonts are wider). After the fixes: layout.spec.ts on every page with Verdana + 0.03em letter
spacing 6/6; layout, mascot, a11y, auth, setup, session-ended on 3 projects 140 passed, 13 skipped.
Review decisions: (1) desktop language buttons at the right edge of the 64rem content column on
/ and /admin: accepted (comes with the in-flow root fix). (2) Mid-word breaks at 320 px/200%:
accepted (WCAG 1.4.10 prefers wrapping to sideways scrolling). (3) Reusing `errors.AUTH_REQUIRED`:
accepted, the AC asks for it. (4) `e2e/home-new.spec.ts` result shape matches `tellTimeResult`
after ENH-0031/0013 (10 x {h,m,chosen,ms}); ENH-0031 is back in progress, so its fix must keep or
update this spec. (5) styles.css/home.css: no code conflicts; only the log conflicted (both sides kept).
New backlog items: none. Proposals: (a) TASK: run `layout.spec.ts` in local e2e with a wide
fallback font (or in the Linux Playwright container) so Windows runs catch what CI catches;
(b) TASK: add `e2e/tell-time.spec.ts` to the testing.md harness layout (tech-writer note).
Blockers / needs from human: none.
Retro note: a "green locally" e2e on Windows is not proof for text-overflow checks; Linux fonts
are wider. Forcing Verdana in the spec found the remaining overflow in one run.

## Handoff — qa-engineer — ENH-0013, ENH-0022, ENH-0028, BUG-0010, BUG-0006, BUG-0007, BUG-0009, ENH-0026 (verification)
Outcome: done. Verdict **GO**. All eight items are `done`: ENH-0013 PASS, ENH-0022 PASS, ENH-0028 PASS, BUG-0010 PASS,
BUG-0006 PASS, BUG-0007 PASS, BUG-0009 PASS, ENH-0026 PASS.
Changed: `team/test-reports/2026-11-29-sprint-02-otto-why.md`; backlog notes/status on the eight items + TASK-0038 note;
new BUG-0012, TASK-0041, TASK-0042.
Tests: staging (`639f491`): smoke 11/11 (EXPECTED_VERSION), signed-out specs + probes 123 passed / 0 failed / 99 skipped.
Local CI=1 (port 4377, same code): `npm test` 737/737 + scripts green; full e2e 3 projects 315 passed, 9 flaky (7 from
my own parallel run clearing `test-results/`, 2 load timeouts), 0 failed, 18 skipped; item specs re-run with no
retries 66/66; QA exploratory probes 42/42. axe 0 serious, CSP 0 violations, reduced motion 0 animations.
New backlog items: BUG-0012 (S3, after a wrong answer on a <= 375x667 phone the labelled clock is out of view);
TASK-0041, TASK-0042 (tech-lead proposals a/b, filed `--by tech-lead` on request).
Blockers / needs from human: none.
Retro note: two Playwright runs in one worktree corrupt each other's traces (shared `test-results/`); give each
parallel run its own worktree or `--output` dir.

## Decision — scrum-master — release hold (2026-11-29)
QA said GO for ENH-0013, ENH-0022, ENH-0028, BUG-0010/0006/0007/0009 and ENH-0026, but main also contains ENH-0031 (levels 4–5), and ENH-0031 is on hold until ENH-0032 (adaptive difficulty) is done. Reverting ENH-0031 would conflict with the tell-time work now in progress. So there is no production tag now. The next release (v0.6.0) ships everything together once ENH-0031, ENH-0032 and BUG-0012 pass QA. BUG-0012 was added to the developer's ENH-0032 branch.

## Handoff — developer — ENH-0031, ENH-0032, BUG-0012
Outcome: done (all three `in-review` on `feat/ENH-0031-0032-adaptive`, rebased on main `6d4d899`, one commit per item).
Changed:
- ENH-0031: `logic/questions.ts` (level-5 distractors: nearest five 3:17 -> 3:15/3:20, one tick off 3:16/3:18; level 4
  unaffected), `logic/questions.test.ts`, `e2e/tell-time.spec.ts` (level-5 kid at 375 px: AC wordings + the 3 longest of
  all 720 per language inside the buttons, >= 44 px, no horizontal scroll).
- ENH-0032: new `logic/levels.ts` (all constants exported: GOOD_AT 9, HARD_AT_MOST 5, ROUNDS_TO_CHANGE 2,
  MIN_PLAUSIBLE_MS 300, RUSHED_MS 2000, TRICKY_MAX 20, TRICKY_PER_ROUND 3, TRICKY_NEED(_RUSHED), MAX_LEVEL;
  `nextLevelState`) and `logic/tricky.ts` (`updateTricky`, `dueTricky`, `cleanTricky`, `capTricky`); `server.ts`
  (`TELL_TIME_DATA_VERSION = 2`, `initialData`, `normalizeData`, `migrate`, `countPlausibleCorrect`; LEVEL_UP_AT gone);
  `manifest.ts` (version 2), `makeRound(level, rng, tricky, roundNo)`, `client/App.tsx` + CSS + i18n en/nb (tag, nudge,
  level line, practise list, learned line). No D1 migration; result schema unchanged.
  Small design deviation: `TellTimeData` also stores `lastNote` (`up|oneMore|top|down|floor|stay`) so the client shows
  the server's level line. XP unchanged (10 per right, fast answers included; ENH-0012 owns that).
  Outside my file list: `src/worker/routes/apps-preview.test.ts` asserted the v1 data shape and the 8/10 rule; updated
  to the v2 shape with exact values (it now also proves the server stores tricky times). `e2e/home-new.spec.ts`
  needed no change (result shape unchanged).
- BUG-0012: `client/App.tsx` + CSS: feedback/explanation live region moved right under the clock; after a wrong pick the
  clock scrolls into view, Got it is focused with `preventScroll` and is sticky at the bottom; smaller highlighted
  clock on short screens. Failing e2e written first (clock 0 % visible at 375x667 and 320x568), now >= 80 %.
Tests: eslint clean, prettier clean, `tsc -b` clean, `npm test` 800/800 + scripts green (tell-time 155),
`npm run build` ok, full e2e CI=1 port 4311, 3 projects: 335 passed, 0 failed, 19 skipped. `layout.spec.ts:128`
(/setup nb 320 px) did not fail locally; it is the known CI-only (Linux fonts) failure another tech-lead is fixing.
Docs needed (not in this branch; ENH-0031 docs are already on main):
- `docs/user-guide.md` (en + nb): "Points and levels": replace "8 or more right moves you up" with: 9 or 10 right in
  two rounds in a row moves you up; 5 or fewer in two rounds in a row moves you back one level (never below 1), you
  keep all your points; 6-8 right means you are on the right level. New "Tricky times": times you get wrong come back
  in the next rounds with the tag "Let's try this one again", leave after 2 right answers in different rounds (3 if
  answered wrong in a hurry); up to 3 per round; the result screen lists "Let's practise these again" and "You learned
  N tricky times!". Very fast taps (under 0.3 s) don't count as right for levels; "Take your time" nudge. After a
  wrong answer on a phone the clock stays on screen (BUG-0012).
- `docs/architecture.md` section 4 "First app": level rules (two good / two hard rounds, 300 ms rule), tell-time
  `version` 2 with `migrate`, `TellTimeData` v2 shape (`goodRounds`, `hardRounds`, `tricky[{h,m,need,right,due}]` max
  20, `lastChange`, `lastNote`, `lastWrong` max 10, `lastLearned`), `logic/levels.ts` / `logic/tricky.ts`; replace
  "level +1 after 8 or more right"; the explanation now sits under the clock. Section 3 note: `app_progress.data` for
  tell-time is version 2 (no D1 migration).
- `CHANGELOG.md`: Added adaptive levels and tricky times (ENH-0032); level-5 wrong options (ENH-0031); Fixed clock
  out of view after a wrong answer on phones (BUG-0012).
Screenshots: scratchpad `s2-adaptive-level-up.png`, `s2-adaptive-drop-back.png`, `s2-adaptive-tricky-times.png`,
`s2-adaptive-bug-0012-375x667.png`, `s2-adaptive-bug-0012-320x568.png`.
New backlog items: none.
Blockers / needs from human: none. Release hold: this branch carries ENH-0032, so levels 4-5 can ship with it once merged
and QA-passed.
Retro note: a fresh worktree needs `.dev.vars` before `npm run build` (docs/development.md); building first gave a
confusing login 500 in e2e.

## Handoff — tech-writer — ENH-0031, ENH-0032, BUG-0012 (docs)
Outcome: done
Changed: branch `docs/ENH-0032-adaptive` (from origin/main `4766662`), docs commit `64fc674`:
- `docs/user-guide.md`: "Points and levels" rewritten (9-10 right two rounds in a row up; 5 or fewer two rounds in a row
  back one level, never below 1, XP kept; 6-8 stay; taps under 0.3 s do not count); new "Tricky times" section (tag, max 3
  per round, one-round gap, 2 right in different rounds or 3 after a rushed (< 2 s) mistake, level fit, cap 20); "Your
  result" lists the level line, "You learned N tricky times!" and "Let's practise these again"; "If you picked a wrong
  answer" covers the phone clock (BUG-0012) and the "Take your time" nudge; "Tip for Norwegian" has an en/nb table of the
  new lines, copied from `i18n/nb.json` on the feature branch.
- `docs/architecture.md`: section 3 note (tell-time `app_progress.data` version 2, no D1 migration, host refuses newer
  rows); section 4 level rules and constants, 300 ms rule, tricky-times algorithm, `TellTimeData` v2 shape incl.
  `lastNote`, `migrate`/`normalizeData`, level-5 wrong options, feedback/explanation under the clock and the phone
  behaviour; "level +1 after 8 or more right" and "version 1" removed.
- `CHANGELOG.md` [Unreleased]: Added ENH-0031 (level-5 wrong options), ENH-0032; Fixed BUG-0012.
Tests: docs only. `npx prettier --check` on the three files passes. Numbers checked against `logic/levels.ts`,
`logic/tricky.ts`, `server.ts`, `client/App.tsx`, `manifest.ts`, `i18n/en.json`/`nb.json` on `origin/feat/ENH-0031-0032-adaptive` (`9f53c12`)
and `src/worker/routes/apps-host.ts` on main.
New backlog items: none.
Blockers / needs from human: none. Note for devops/tech-lead: once v2 data is stored, a rollback to a v1 build refuses
tell-time progress rows (`resolveProgress` throws on a newer version); the runbook rollback section may need a line.
Retro note: the developer's exact "docs needed" list and the constants in one file made every number quick to verify.

## Handoff — tech-lead — ENH-0031, ENH-0032, BUG-0012 (review + merge)
Outcome: done. All three PASS, `in-test`.
Changed: main `f47a204` (squash of `feat/ENH-0031-0032-adaptive`, rebased on `4766662`), `633ad6c` (squash of
`docs/ENH-0032-adaptive`), plus this bookkeeping commit. Rebase conflicts in `BUG-0012.md` and this log were resolved
by keeping both sides (developer and tech-writer blocks both kept).
Review: server stays authoritative (recount from answers, schema `{answers}` unchanged, claimed score and tricky list
stripped); `lastNote` deviation accepted (server-written output only, allowlisted on read, needed to tell floor/stay
and top/oneMore apart); `migrate` never throws (v1, `{}`, null, junk tested); XP unchanged; no D1 migration;
`apps-preview.test.ts` still proves the claimed score is ignored end to end. Docs checked against the code (nb strings,
constants, v2 shape incl. `lastNote`).
Tests (branch 9f53c12; main only changed team files since): eslint, prettier, typecheck clean; `npm test` 800/800 +
scripts 40/40; build ok; full e2e CI=1 port 4352, 3 projects: 335 passed, 0 failed, 19 skipped. CI on main: see the
Scrum Master handoff.
New backlog items: TASK-0043 (rollback below tell-time data v2 refuses stored progress; runbook line).
Blockers / needs from human: none.
Retro note: the developer's exact docs list let the writer and the review check every number quickly; the docs branch
arriving after review cost one extra round trip.

## Handoff — qa-engineer — ENH-0031, ENH-0032, BUG-0012 (verification, v0.6.0 RC)
Outcome: done. Verdict **GO** for production v0.6.0 (no open S1/S2). ENH-0031 PASS, ENH-0032 PASS, BUG-0012 PASS, all `done`.
Changed: `team/test-reports/2026-11-30-sprint-02-adaptive-rc.md`; backlog status/notes on ENH-0031, ENH-0032, BUG-0012; notes on
TASK-0043 (a rollback below v2 also 500s the home game list; do the runbook line with v0.6.0), BUG-0003 (`/robots.txt` is HTML too),
ENH-0013; new BUG-0013, BUG-0014.
Tests: staging `051b4d4`: smoke 11/11 (EXPECTED_VERSION), signed-out specs 42 passed / 0 failed / 34 skipped, headers OK,
Lighthouse a11y 100 (perf not measurable, NO_NAVSTART). Local CI=1 `051b4d4` (port 4366): `npm test` 800/800 + scripts 40/40;
full e2e 3 projects 332 passed, 1 failed + 2 flaky (all BUG-0014 harness timeouts), 19 skipped; tell-time + home-new alone, no
retries, 24/24; QA probes 28 API rounds (levels/tricky/migration) + UI en/nb at 375x667 and 320x568 with 200% text: 13/14 (1 → BUG-0013).
New backlog items: BUG-0013 (S3, nb explanation hand lines overflow at 320 px/200% text, from ENH-0013, not a regression of this
release), BUG-0014 (S3, seeded tell-time e2e tests hit the 30 s timeout in a full local run).
Blockers / needs from human: none.
Retro note: driving the level and tricky rules straight through the results API (28 rounds in seconds) proved them much faster
than playing them in the UI; a probe at 200% text across both languages found the one layout gap the specs miss.

## Handoff — devops-engineer — TASK-0043, v0.6.0 release (stopped: CI red)
Outcome: partial. TASK-0043 done and in-test. **v0.6.0 not released**: CI on main is red, so no tag was pushed, the
production pipeline did not run and production is unchanged (still v0.5.0, `869d343`). CHANGELOG not moved.
Changed: main `fa20621` "TASK-0043: runbook rollback note for tell-time data v2" (`docs/runbook.md` → Roll back:
prefer roll-forward; rolling back to v0.5.0 or earlier gives a 500 in Tell the time and on `GET /api/apps` (home
game list) for kids who played since v0.6.0, no progress lost; instead roll forward to v0.6.1, hide `tell-time` via
`PREVIEW_ONLY_APP_IDS`, or roll back only to a v0.6.0+ version). TASK-0043 → in-test. Plus this team/ commit.
Tests: on `fa20621`: Deploy staging 46609463034 **success**; CI 46609462850 **failure** — lint, typecheck, unit tests,
build, E2E all passed; only "Dependency audit" (`npm audit --audit-level=high`) failed: cross-spawn 7.0.0-7.0.6
critical (GHSA-ghv9-86vm-4v8m, command injection on Windows), via `eslint@10.15.0` (devDependency, not in the Worker
bundle). New advisory: the same lockfile passed on 2026-11-30. Local prettier check on the changed docs clean.
New backlog items: BUG-0015 (S2, ci: audit fails on cross-spawn; fix = `npm audit fix` lockfile bump on a fix branch).
Blockers / needs from human: none. Needs Scrum Master: fix BUG-0015 (developer, small lockfile change) and merge;
once CI and Deploy staging are green on that commit, re-run the v0.6.0 release (tag the new green head, which
includes `fa20621`). BUG-0015 is an open S2, so policy B waits for it anyway.
Retro note: a docs-only commit was enough to surface a newly published advisory; the "stop on red" rule kept a
release from going out on a red main.

## Handoff — developer — BUG-0015
Outcome: done (in-review). Branch `fix/BUG-0015-cross-spawn`, commit `b230833` "BUG-0015: update cross-spawn via npm audit fix", pushed; not merged.
Changed: `package-lock.json` only (3+/3-). `npm audit fix` without `--force`: `cross-spawn` 7.0.6 -> 7.1.2 (dev, via
`eslint@10.15.0`; version, resolved, integrity). No other package changed; `package.json` untouched; no major bumps.
Tests: `npm audit --audit-level=high` 0 vulnerabilities; `npx eslint . --ignore-pattern ".claude/**"` clean; typecheck ok;
`npm test` 800/800 + scripts 40/40; build ok; e2e smoke CI=1 port 4377 desktop-chromium (home, auth, apps, csp, routing)
32 passed, 0 failed, 1 skipped. Branch CI 46652122651: all jobs success incl. "Dependency audit" and E2E.
No new regression test: dependency-only fix; the CI audit step is the guard.
New backlog items: none.
Blockers / needs from human: none. Needs tech-lead: review + squash-merge, then devops re-runs the v0.6.0 release on the new green head.
Retro note: in a fresh worktree, `ensure-dev-vars.mjs` must run before `npm run build` for CI=1 e2e (preview reads `.dev.vars`
from `dist/`); building first gave 20 false login failures and one wasted e2e run.

## Handoff — tech-lead — BUG-0015
Outcome: done. Reviewed `fix/BUG-0015-cross-spawn` (`b230833`) and squash-merged it to `main`. BUG-0015 → in-test.
Changed: `package-lock.json` (cross-spawn 7.0.6 -> 7.1.2, dev, via eslint), `team/backlog/BUG-0015.md`, this log.
Review: diff is the single lockfile entry (3+/3-). The `resolved` URL is registry.npmjs.org, the integrity matches
`npm view cross-spawn@7.1.2 dist.integrity`, the dependency ranges are unchanged, and `package.json` is untouched.
Tests: branch CI 46652122651 all jobs success (lint/typecheck/unit/build/audit, E2E). The main CI and Deploy staging run
IDs for the merge commit are in the handoff to the Scrum Master. `main` is held for v0.6.0, so there was no follow-up commit.
New backlog items: none.
Blockers / needs from human: none. Next: QA confirms the green "Dependency audit" step on the main CI run, then devops
re-runs the v0.6.0 release on this head.
Retro note: verifying the lockfile integrity against `npm view` took one command, which is cheap assurance for dependency-only fixes.

Main-branch runs for `9c3141b` (BUG-0015 merge), logged by QA: CI 46678075152 success (incl. "Dependency audit"),
Deploy staging 46678075775 success.

## Handoff — qa-engineer — BUG-0015, TASK-0043, v0.6.0 RC re-check
Outcome: done. **Verdict: GO for v0.6.0 at `9c3141b`.** BUG-0015 → done, TASK-0043 → done.
Changed: `team/test-reports/2026-11-30-sprint-02-adaptive-rc.md` (addendum), `team/backlog/BUG-0015.md`, `team/backlog/TASK-0043.md`, this log.
Tests: CI 46678075152 success (audit step green, E2E 335 passed/19 skipped); lockfile diff is only cross-spawn 7.0.6 → 7.1.2;
since `051b4d4` only the runbook, the lockfile and team/ changed; staging `/api/health` version `9c3141b`; staging smoke 11/11 pass.
Open S1/S2: 0.
New backlog items: none.
Blockers / needs from human: none for QA. Production release of v0.6.0 still needs the human's "go" (Scrum Master).
Retro note: the "only lockfile + docs since the last GO" diff made a re-verification cheap and safe.

## Handoff — devops-engineer — v0.6.0 release (second attempt)
Outcome: done. **v0.6.0 is live on production** (https://skillquest.eikeli.workers.dev), commit `9c3141b`.
Authorization: release policy B (QA GO for RC `9c3141b` in the 2026-12-02 addendum of
`team/test-reports/2026-11-30-sprint-02-adaptive-rc.md`; `backlog.py list --status open` shows 0 open S1/S2).
Changed: annotated tag `v0.6.0` → `9c3141b` (pushed; pre-checked CI 46678075152 and Deploy staging 46678075775 both
success on `9c3141b`). Bookkeeping commit on main: `CHANGELOG.md` (`## [0.6.0] - 2026-12-02` under an empty
`[Unreleased]`; added TASK-0043 under Added and BUG-0015 under Fixed as a dev-only line, like BUG-0001 in 0.2.0),
`docs/runbook.md` Release history row v0.6.0, this log.
Tests: Deploy production 46843843080 **success** (release guard, lint + unit gate, D1 migrations, deploy, PIN_PEPPER
check, smoke job; admin setup code upload skipped, 1 admin exists). Local smoke against production
(`BASE_URL=https://skillquest.eikeli.workers.dev EXPECTED_VERSION=9c3141b`): **11 passed, 0 failed** (10.3 s).
`/api/health` → `{"status":"ok","db":"ok","version":"9c3141b"}`; headers CSP, HSTS (1 year, includeSubDomains),
`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`; `http://` → 301 `https://`.
`admin-access.yml` not run. No migration files changed since v0.5.0.
New backlog items: none.
Blockers / needs from human: none. Rollback note: do not roll back below v0.6.0 (runbook "Roll back", TASK-0043).
Retro note: the "stop on red" first attempt plus a lockfile-only fix made the second attempt a straight run with no surprises.

Addendum (devops-engineer, after the v0.6.0 bookkeeping push): CI 46849653345 on `6cd670c` **failure**, only the
"Dependency audit" step: new high advisory for `ws` 8.0.0-8.22.2 (GHSA-37g9-w4hg-h9qr), dev tooling only (wrangler,
miniflare, @cloudflare/vite-plugin, jsdom). Main was already red on the QA commit `7e0dbe3` (CI 46843677319, same
cause; it was still running when the tag was pushed). Released `9c3141b` had a green CI 46678075152 and production is
healthy. Deploy staging 46849653336 on `6cd670c` success. Filed BUG-0016 (S2, ci). Not fixed here (stop on red; do not
use `npm audit fix --force`, it downgrades @cloudflare/vite-plugin to 0.1.1).

## Handoff — developer — BUG-0004, BUG-0011, TASK-0040
Outcome: done (all three `in-review` on `fix/BUG-0004-0011-e2e-flakes`)
Changed:
- Root cause (BUG-0004 and BUG-0011): the "with zero admins" redeem test deleted every local
  admin, and with them every admin session, while admin specs ran in parallel in the other
  projects. It now lives in `e2e/setup-redeem.spec.ts`, which runs only in a new `zero-admin`
  project. That project is the `teardown` of a new `local-d1` setup project, and the three
  device projects depend on `local-d1`, so Playwright starts `zero-admin` only after all of them
  have finished. This also works with `--project=desktop-chromium` alone, needs no
  `package.json` change, and a failure in `zero-admin` never skips the other projects.
- `playwright.config.ts`: the `local-d1` and `zero-admin` projects; the device projects get
  `dependencies` and `testIgnore`. The CI webServer runs `node scripts/ensure-dev-vars.mjs --build`
  first (TASK-0040).
- `e2e/helpers/local-d1.ts`: every wrangler call is retried on SQLITE_BUSY with backoff (5 tries,
  about 5 s, as the AC asks). This is a retry inside the helper, not a test retry. Each step makes
  one wrangler call: `createLocalSetupCode(purpose, {beforeSql})`, and `resetLocalToSeed()`
  replaces `localD1` + `reseedLocal` in afterAll. The beforeAll also resets, so "admin exists"
  never depends on an earlier attempt. `reseedLocal` is removed (it had no other users).
  Unit tests are in `e2e/helpers/local-d1.test.ts` (run in `local-d1`).
- New files: `e2e/local-d1.setup.ts` (checks that the seed admin and learner can sign in) and
  `e2e/helpers/setup-page.ts` (the /setup texts and `fillSetup`, shared by both setup specs).
  `e2e/setup.spec.ts` keeps only the page checks.
- `e2e/admin-users.spec.ts`: removed `retries: 2` and the 40 s sign-in wait loop. It now uses a
  plain `loginViaApi`.
- TASK-0040: `scripts/ensure-dev-vars.mjs --build` copies `.dev.vars` into `dist/<worker>/` when
  the build has none, and never replaces an existing one. Unit tests are in
  `scripts/ensure-dev-vars.test.mjs`. Checked by hand: removed dist and .dev.vars, built, ran
  CI=1, and sign-ins worked.
- `docs/testing.md`: new "Test projects" section, the redeem spec section rewritten, the harness
  layout, the webServer paragraph, and the admin-console workaround paragraph removed.
- Backlog files: BUG-0011 and TASK-0040 got a description and acceptance criteria.
Tests: lint and prettier clean; build OK; vitest 737/737 (52 files); scripts 46/46.
Affected specs (`setup.spec.ts`, `admin-users.spec.ts`, plus `local-d1` and `zero-admin`) with
CI=1, 2 workers, `--retries=0`, all 3 projects, 5 runs in a row: 74 passed each time, 0 failed.
`zero-admin` ran last in every run. Full `CI=1 npm run test:e2e --retries=0` once: 329 passed,
9 skipped, 0 failed (4.9 min). Port 4388, own registry path, own `--output` for each run.
BUG-0004 AC 3 asks for 5 full-suite runs; per the brief I ran the affected specs 5 times and the
full suite once.
Doc changes needed:
- `docs/testing.md`: done in this branch.
- `docs/testing.md` §2.5 ("level 4 to 5" in tell-time) and §2.7 (home.spec Admin link) still
  describe `retries: 2` and the admin wait "while `e2e/setup.spec.ts` briefly removes the admin".
  The code still has those workarounds and the files are not mine, so I left both lines. Update
  them when the workarounds go (proposal 1).
- `docs/development.md` around line 287-308 (CI e2e and .dev.vars): optionally add that a local
  `CI=1` run now fixes a build made without `.dev.vars` by itself (TASK-0040).
- CHANGELOG: none (developer-only change).
New backlog items: none (per brief). Proposals:
1. task S: remove the admin sign-in waits and `retries: 2` from `e2e/home.spec.ts`,
   `e2e/layout.spec.ts`, `e2e/tell-time.spec.ts` and `e2e/home-new.spec.ts`. They are no longer
   needed. Then update `docs/testing.md` §2.5 and §2.7.
2. TASK-0019 (isolate the zero-admin window) is fixed by this branch. The tech-lead can close it
   with the merge.
Blockers / needs from human: none
Retro note: Playwright `teardown` projects isolate a destructive spec without touching
package.json or CI. Note that a file filter does not limit dependency projects (`--no-deps` skips
them).

## Handoff — tech-lead — BUG-0004, BUG-0011, TASK-0040, TASK-0019 (review + merge)
Outcome: done (approved; squash-merged to `main` in this commit, `fix/BUG-0004-0011-e2e-flakes` deleted)
Changed: rebased the branch on `161b437` (one conflict: this log, both sides kept), squash-merged.
Backlog: BUG-0004, BUG-0011, TASK-0040 → `in-test`; TASK-0019 → `in-test` (sprint 2), fixed by the same change.
Review: `zero-admin` is the Playwright `teardown` of `local-d1`; the three device projects depend on `local-d1`
and ignore `setup-redeem.spec.ts` and `helpers/**`. Checked: it runs last in full runs; it also runs with
`--project=desktop-chromium` alone; an injected failure in `zero-admin` exits 1, the rest of the serial
block shows "did not run" (not skipped silently), and afterAll still leaves only the seed admin and 0 codes.
SQLITE_BUSY retry is bounded (5 tries, about 5 s) and only on lock errors; other errors fail at once.
CI timing: the zero-admin phase took about 30 s locally; full run 6.9 to 9.5 min on Windows, well inside the 20 min job.
Tests: eslint + prettier clean; typecheck OK; vitest 800/800 (54 files); scripts 46/46; build OK.
Full `CI=1` e2e (3 device projects, port 4393, own registry and output) twice: 341 passed, 9 skipped, 0 failed,
0 retries each. CI run IDs: in the Scrum Master report.
New backlog items: none (one agent files per batch). Proposed: task S, remove the leftover admin sign-in
waits and `retries: 2` from `e2e/home.spec.ts`, `layout.spec.ts`, `home-new.spec.ts`, `language.spec.ts`,
`tell-time.spec.ts` (after ENH-0012 merges), and update `docs/testing.md` §2.5 and §2.7.
Non-blocking review note: the project-name guard in `setup-redeem.spec.ts` beforeAll would turn a project
rename into 5 skips. `testMatch` already scopes the file, so the guard could be dropped in that follow-up.
Blockers / needs from human: none
Retro note: teardown projects isolate destructive specs cleanly; injecting a failure on purpose was the quickest way to prove nothing is masked.

## Handoff — developer — ENH-0012
Outcome: done (in-review). Branch `feat/ENH-0012-points` (from `161b437`), pushed; not merged.
Changed: new `src/apps/tell-time/logic/scoring.ts` (+test), `logic/summary.ts` (+test); `server.ts` (+test): XP via `scoreRound` (10 per right answer >= 300 ms, +2 from the 3rd in a row, cap 150, perfect = 116; < 300 ms = 0 XP and breaks the run), duplicate time -> `400 VALIDATION` on `answers`, data version 2 -> 3 (`lastStars`, `lastBonus`, `bestStreak`; `migrate` keeps v1/v2, never throws). `client/App.tsx`, `tell-time.css`, `i18n/en.json`, `i18n/nb.json`, `App.test.tsx`: streak pill on the feedback line, summary (Otto slot, stars, XP with bonus, level badge, ENH-0032 level line, what's next). New shared `src/client/components/game/` (LevelBadge, StreakCounter, StarRating, game.css, test). `src/worker/routes/apps-preview.test.ts` (new XP numbers + duplicate 400). `e2e/tell-time.spec.ts` (new XP/stars/streak checks, new 375 px en+nb spec). `team/backlog/ENH-0012.md`.
No D1 migration. Result schema still `{answers}`. Level rules untouched (`scoreRound` never sees `level`).
Tests: eslint clean; prettier clean; typecheck ok; `npm test` 844/844 + scripts; build ok; full e2e `CI=1 E2E_PORT=4392` (desktop/mobile/tablet) 341 passed, 0 failed, 19 skipped (9.8 min); tell-time spec re-run after a screenshot tweak 9/9. BUG-0014 not hit, no timeouts raised.
New backlog items: none.
Blockers / needs from human: none.
Doc changes needed: user-guide.md (Your result + Points and levels: stars bands, streak bonus, 0 XP under 0.3 s, what's next, "3 in a row!"), architecture.md section 4 (scoring.ts, data v3 shape, duplicate 400, known limit now 116 XP, shared game components no longer "planned"), CHANGELOG [Unreleased] Added line, runbook.md Roll back (do not roll back below the release with ENH-0012: data v3 rows give 500 on v0.6.0).
Retro note: reusing ENH-0032's `realServer` fake host in App tests made the summary checks exact with no mocks to keep in sync.

## Handoff — tech-writer — ENH-0012 (docs)
Outcome: done. Branch `docs/ENH-0012-points` (from `161b437`), pushed; not merged. Every number checked against `origin/feat/ENH-0012-points` (`logic/scoring.ts`, `logic/summary.ts`, `logic/levels.ts`, `server.ts`, `client/App.tsx`, `src/client/components/game/`, `i18n/en.json`, `i18n/nb.json`).
Changed: `docs/user-guide.md` (Answer a question: "3 in a row!"; Your result: stars, "+N XP, including +M streak bonus", level badge, what's next; Points and levels: streak bonus, perfect round 116 XP, under 0.3 s = 0 XP and ends the run, star bands table; Tip for Norwegian: new nb strings), `docs/architecture.md` (section 3 data note v3; section 4: shared game components LevelBadge/StreakCounter/StarRating with labels passed in, no longer planned; Scoring and Result screen bullets; duplicate time -> 400 VALIDATION on `answers`; known limit 116 XP; data v3 shape and 1/2 -> 3 migrate; ENH-0012 dropped from Planned; repo layout), `docs/runbook.md` (Roll back: do not roll back below the release with ENH-0012, planned v0.7.0; data version table; v3 rows give 500 on v0.6.0), `CHANGELOG.md` ([Unreleased] Added, one ENH-0012 line), this log.
Tests: `prettier --check` on the 4 docs files: clean.
New backlog items: none.
Blockers / needs from human: none. Merge after `feat/ENH-0012-points`. At release, devops replaces "planned as v0.7.0" with the real tag in the runbook if it differs. The user-guide example "+92 XP, including +12 streak bonus" is 8 right in a row (80 + 6 x 2).
Retro note: the developer's exact "Doc changes needed" list made this a straight check-and-write; the one fix was an impossible XP example I first drafted (+94/+14 with 8 right).

## Handoff — tech-lead — ENH-0012
Outcome: done. Reviewed and squash-merged code `a39f9ff` and docs `5a6bb55` to `main` (both rebased onto `d447486`; log conflicts were append-only, all sides kept). ENH-0012 → in-test.
Decisions: (1) stars from `data.lastStars` accepted: `data.last` still counts sub-300 ms taps. (2) a right answer under 300 ms breaks the streak, consistent with the level rule and the AC. (3) one next-step line: review fix commit hides the "what's next" line (`tt-goal`) when ENH-0032's level note is `oneMore` or `top` (same message twice otherwise); unit test added; user guide and architecture updated to match. Also fixed the `tell-time/` repo-layout line in `docs/architecture.md`.
Checked: XP is a server recount; result schema still `{answers}`; `migrate` 1/2 → 3 never throws (junk inputs tested); a time asked twice gives `400 VALIDATION` on `answers`, progress unchanged; no D1 migration; `src/client/components/game/` is where the item asked for the shared primitives, so it is in scope. Seams for TASK-0038 (`logic/wording.ts` untouched) and ENH-0027 (`resultMascot()`, `EXPLANATION_MASCOT`) are clean. Runbook rollback rule is now "not below the release with ENH-0012 (planned v0.7.0)".
Changed: `src/apps/tell-time/client/App.tsx`, `App.test.tsx` (review fix), `docs/architecture.md`, `docs/user-guide.md` (review edits), `team/backlog/ENH-0012.md`, this log.
Tests: eslint clean, prettier clean, typecheck ok, `npm test` 845/845 + scripts, build ok; full e2e `CI=1 E2E_PORT=4394` 356 passed, 0 failed, 11 skipped (6.7 min). Main CI 46874248299 on `5a6bb55`: E2E success, only "Dependency audit" fails (BUG-0016). Deploy staging 46874248402 success (`a39f9ff`: CI 46874158272 cancelled by the docs push, Deploy staging 46874158144 success).
New backlog items: none.
Blockers / needs from human: none. Remote branches `feat/ENH-0012-points` and `docs/ENH-0012-points` were not deleted (the permission system denied the push --delete); the Scrum Master or devops should delete them.
Retro note: the developer's explicit "Choices for the tech-lead" list made the review quick; the one real issue (two lines saying the same thing) only showed up by reading the rendered strings side by side.

## Handoff — developer — BUG-0016
Outcome: done (in-review). Branch `fix/BUG-0016-ws` (`a611a82` + team/ commit), not merged.
Changed: `package.json` (new `"overrides": { "ws": "^8.23.0" }`), `package-lock.json` (ws 8.22.0 -> 8.23.1 at the root;
nested ws 8.21.0 copies under miniflare, wrangler and @cloudflare/vitest-plugin removed), `team/backlog/BUG-0016.md`, this log.
No other package version changed (wrangler 4.168.0, @cloudflare/vite-plugin 1.70.1, @cloudflare/vitest-plugin 1.9.2, jsdom 27.4.0 as before).
Why an override: the advisory is patched in ws 8.23.0, not 8.22.3. Plain `npm audit fix` offers only `--force` (rejected).
Even the newest Cloudflare tooling pins ws exactly to vulnerable versions: miniflare 5.20261129.0-beta (wrangler 4.170.0,
vitest-plugin 1.10.2) pins 8.21.0, and vite-plugin 1.70.2 pins 8.22.0. So a version bump does not help (and Dependabot PR #4 is only vite-plugin 1.70.2).
Remove the override once Cloudflare ships ws >= 8.23.0. The ws 8.23.1 integrity matches `npm view`.
Tests: `npm audit --audit-level=high` 0 vulnerabilities; eslint clean; typecheck ok; `npm test` 800/800 + scripts 40/40;
build ok; full e2e CI=1 on port 4391: 342 passed, 21 skipped, 2 flaky (tell-time ENH-0031 level-4-to-5 on mobile-chromium, level-5
wordings on tablet-chromium; both passed on retry and are unrelated to ws). Branch CI 46874141868 success (both jobs, incl. audit).
wrangler/miniflare were not bumped, so I skipped the dev/D1 check.
New backlog items: none (proposed: watch the 2 tell-time e2e flakes above; owner of `e2e/tell-time.spec.ts` to judge).
Blockers / needs from human: none. Needs tech-lead: review + squash-merge.
Retro note: checking the advisory's real first-patched version and the newest upstream pins first ruled out options 1 and 2 in two commands.

## Handoff — developer — TASK-0038
Outcome: done (in-review, not merged)
Changed: branch `chore/TASK-0038-nb-wording` (bd222ab, 0b78ff6): src/apps/tell-time/logic/wording.ts (+test), explain.ts (+explain.test.ts, explain.property.test.ts), src/apps/tell-time/i18n/nb.json (why.rule.half, why.rule.to_one/_other), e2e/tell-time.spec.ts (375 px longest-wording list), docs/user-guide.md (level-5 example, Norwegian tip). Rule: five-minute marks keep the halv system; all other minutes count from the nearest whole hour with "minutt/minutter" (3:16 "seksten minutter over tre", 3:38 "tjueto minutter på fire"); "halv" never off the five-minute marks. Before/after table in TASK-0038 notes.
Tests: eslint 0 errors, prettier clean, typecheck ok, npm test 57 files / 860 passed, build ok; e2e tell-time.spec.ts (desktop/mobile/tablet, CI=1, port 4395): 37 passed, 1 flaky (ENH-0012 en perfect-round on desktop, passed on retry, unrelated to wording); 375 px fit check passed with "tjueåtte minutter over elleve".
New backlog items: none
Blockers / needs from human: please confirm 3:16 = "seksten minutter over tre" (decision (a) wrote "seksten over tre"; I applied (c) "include minutter" to every non-five minute), and that 3:23 "tjuetre minutter over tre" / 3:38 "tjueto minutter på fire" are fine (the alternative keeps "på/over halv" for 20-40).
Retro note: the explicit tie-break rule from the SM ("non-five minutes = N minutter over/på") made the 20-40 range decidable without another round-trip.

## Handoff — tech-lead — BUG-0016
Outcome: done. Approved and squash-merged `fix/BUG-0016-ws` to `main` as `9e055fa`; BUG-0016 `in-test`; remote branch deleted.
Review: npm `overrides` `"ws": "^8.23.0"` accepted (miniflare/wrangler/vitest-plugin pin ws 8.21.0 exactly, vite-plugin 8.22.0; first patched is 8.23.0; 8.21 -> 8.23 is semver-minor). The overridden ws is exercised by unit tests (vitest-plugin -> miniflare) and e2e (wrangler d1 migrate/seed + vite preview -> miniflare/workerd). Caret is right (excludes vulnerable range, stays < 9, takes later 8.x patches). Lockfile diff is ws only; 8.23.1 integrity matches `npm view`. Removal note is in BUG-0016.
Changed: `package.json`, `package-lock.json`, `team/backlog/BUG-0016.md`, `team/backlog/BUG-0014.md` (note: the 2 flaky tell-time specs again, now also on mobile-chromium), this log. Append-only conflict with the ENH-0012 handoff in this log kept both sides.
Tests: local on merged tree: `npm ci`; `npm audit --audit-level=high` 0 vulnerabilities; `npm ls ws` only 8.23.1; eslint clean (with `.claude/**` ignored, TASK-0021); `npm test` 57 files / 845 passed. Main CI 46934690281 on `9e055fa` success (both jobs, incl. "Dependency audit"); Deploy staging 46934690317 success.
New backlog items: none.
Blockers / needs from human: none.
Retro note: the developer's log listed the exact upstream pins and the unchanged packages, so the lockfile review was a quick check against that list.

## Handoff — developer — ENH-0027
Outcome: done (in-review, not merged). Branch `feat/ENH-0027-otto-game` (3 code commits + backlog/log commit) from `85e0c47`.
What: Otto reacts in Tell the time. Shared `GameMascot` + `useMascotReaction(right, turn)` in `src/client/components/mascot/` (exported from its `index.ts`, not from `components/game/`, which was outside my file list). Lines in the `mascot` namespace: `game.right.1-3`, `game.wrong.1-3`, `game.roundCheer`, `game.roundHelp` (en + nb). Right/wrong: a 48 px decorative Otto (cheer/help) and his line in one row inside the existing `role="status"` live region, under the feedback line and above "How to read it". `Explanation`'s own mascot slot is left unused (`EXPLANATION_MASCOT` removed) so the explanation keeps its full width at 320 px. Result: Otto (96 px) in `.tt-result__head` beside the title; cheer for 8+ right (and stars not 0), else help. His line is `tt-otto-line`, or at 0 stars ENH-0012's "Good practice! Try again?" (`tt-encourage`), so there is one encouraging line, not two. Reduced motion: no animation class. "Got it" focus behaviour unchanged.
Changed: `src/client/components/mascot/GameMascot.tsx` (new), `GameMascot.test.tsx` (new), `index.ts`, `mascot.css`; `src/client/i18n/en/mascot.json`, `nb/mascot.json`; `src/apps/tell-time/client/App.tsx`, `App.test.tsx`, `tell-time.css`; `e2e/tell-time.spec.ts`; `team/backlog/ENH-0027.md`, this log. The tell-time en/nb i18n files were not touched.
Tests: eslint clean, prettier clean, `tsc -b` ok, `npm test` 857/857 + scripts 46/46, build ok. Full e2e `CI=1 E2E_PORT=4396`: 356 passed, 0 failed, 9 skipped. After a CSS tweak, rerun of tell-time + mascot + layout specs on all 3 device projects: 92 passed. BUG-0012 at 375x667 and 320x568 green.
Doc changes needed: (1) `docs/architecture.md` section 4: under rule 4 add `GameMascot`/`useMascotReaction` (from `src/client/components/mascot`) for game reactions; in "First app" replace the `resultMascot(correct)` sentence (Otto beside the result title, cheer for 8+ right and stars not 0, else help; line `tt-otto-line`, or "Try again?" at 0 stars) and the `EXPLANATION_MASCOT` sentence (slot unused; Otto sits in a row in the live region above the explanation); say in the Feedback bullet that the live region also holds Otto's line. Section 5: add `game.right.*`, `game.wrong.*`, `game.roundCheer`, `game.roundHelp` to the `mascot` row and ENH-0027 to its status. (2) `docs/development.md` "Using the mascot": a short `GameMascot` example (inside the game's live region, decorative picture, the line is plain text). (3) `docs/user-guide.md` "Answer a question" / "If you picked a wrong answer" / "Your result": Otto cheers ("Great job!") on a right answer, says something kind ("Almost! Let's look together.") on a wrong one, and on the result cheers for 8 or more right, else encourages; nb names in "Tip for Norwegian" ("Kjempebra!", "Nesten! Vi ser på det sammen."). (4) `CHANGELOG.md` Unreleased: "Otto cheers and helps in Tell the time (ENH-0027)". (5) `docs/testing.md` only if it lists e2e coverage per spec: the new ENH-0027 describe in `e2e/tell-time.spec.ts`.
Screenshots (375 px, mobile-chromium): `s2-otto-game-{right,wrong,result}-{en,nb}.png` in the session scratchpad.
New backlog items: none.
Blockers / needs from human: none. The nb lines are new strings in the `mascot` namespace only (no change to the nb tell-time file or `logic/*`), so no conflict with the parallel nb wording work. An nb native check of "Bra jobba!", "Godt forsøk! La oss se på viserne." and "Hver runde gjør deg flinkere. La oss øve videre!" during QA is welcome.
Retro note: the prepared slots and the exact AC made this quick; the one design call was moving Otto out of the explanation slot, because a 72 px column there squeezed the explanation on a 320 px phone.

## Handoff — tech-writer — ENH-0027 (docs)
Outcome: done. Branch `docs/ENH-0027-otto-game` (from `1e1c53d`), pushed; not merged. Every line checked against `origin/feat/ENH-0027-otto-game` (`GameMascot.tsx`, `mascot/index.ts`, `Mascot.tsx` sizes, `tell-time/client/App.tsx`, `i18n/{en,nb}/mascot.json`, `e2e/tell-time.spec.ts`).
Changed: `docs/architecture.md` (section 4 rule 4: `GameMascot` + `useMascotReaction` from `src/client/components/mascot`; result screen: Otto 96 px beside the title, `resultMood` cheer for 8+ right unless 0 stars, one line `tt-otto-line` or `tt-encourage`; feedback bullet: Otto's row in the live region; `Explanation` mascot slot unused; section 5 `mascot` row with `game.*` keys and ENH-0027), `docs/development.md` ("Using the mascot": new `GameMascot` subsection with example), `docs/user-guide.md` (Answer a question, If you picked a wrong answer, Your result; Otto's nb lines as a separate list under the "Tip for Norwegian" table, no table rows touched), `docs/testing.md` (§2.5: ENH-0027 e2e describe, nb full-round checks, unit/component files), `CHANGELOG.md` ([Unreleased] Added), this log.
Tests: `prettier --check` on the 5 docs files: clean.
New backlog items: none.
Blockers / needs from human: none. Merge after `feat/ENH-0027-otto-game`. The user guide's "Good practice! Try again?" table row stays valid (Otto now says it at 0 stars). Small risk of a merge conflict with `chore/TASK-0038-nb-wording` only if it appends rows after "Top level!".
Retro note: the developer's exact list plus the e2e spec's EN/NB string tables made checking every quoted line fast.

## Handoff — developer — TASK-0038 (final nb rule)
Outcome: done (in-review, not merged)
Changed: branch `chore/TASK-0038-nb-wording` (bd222ab, 0b78ff6, 69c38c0 + backlog/log commit): src/apps/tell-time/logic/wording.ts (+test), explain.property.test.ts, explain.test.ts (explain.ts ends identical to main), src/apps/tell-time/i18n/nb.json (why.rule.half "halvveis", why.rule.to "igjen til 12"), e2e/tell-time.spec.ts (375 px list: "fjorten minutter over halv elleve", longest nb, 33 chars), docs/user-guide.md (Norwegian tip + level-5 table). Rule: the stakeholder's final rule — halv system for every minute, "minutter" off the five-minute marks ("ett minutt" for 1). Before/after table in TASK-0038 notes.
Tests: eslint 0 errors, prettier clean, typecheck ok, npm test 57 files / 857 passed, build ok; e2e tell-time.spec.ts (desktop/mobile/tablet, CI=1, port 4395): 37 passed, 1 flaky (ENH-0012 en perfect-round, tablet, passed on retry; same test flaked on desktop in the previous run; unrelated to wording).
New backlog items: none
Blockers / needs from human: none. Note: the main checkout still has uncommitted TASK-0038.md / sprint-02 log.md edits from the first pass (superseded by this branch); the SM should discard them instead of committing.
Retro note: a rule given as a full table (all four ranges + examples) settled it in one pass; the earlier single-example decision needed a guess.

## Handoff — qa-engineer — sprint 02 regression, v0.7.0 RC (ENH-0012, ENH-0027, TASK-0038, BUG-0016, BUG-0004, BUG-0011, TASK-0019, TASK-0040)
Outcome: done. **Verdict: GO** for production v0.7.0 at `1e2a391`. Open S1/S2: 0.
Changed: `team/test-reports/2026-12-03-sprint-02-regression.md` (new); backlog: ENH-0012, ENH-0027, TASK-0038, BUG-0016, BUG-0004, BUG-0011, TASK-0019, TASK-0040 → done (notes); notes on BUG-0014 and BUG-0013; new BUG-0017, ENH-0037; this log.
Tests: main CI 47063798554 on 1e2a391: Vitest 870/870, scripts 46/46, audit 0, e2e 355 passed (1 flaky, BUG-0014). Local CI=1 full e2e on 3 projects: run 4 355 passed / 0 failed / 9 skipped / 1 flaky (BUG-0014); run 5 (with QA probe load) 0 product failures / 2 flaky (BUG-0014); a clean rerun was stopped by the host for low memory (void). QA probe 45/51 (6 = BUG-0013 known + my own badge-text check). Staging: smoke EXPECTED_VERSION=1e2a391 11/11; signed-out e2e 46 passed, 50 skipped. Upgrade v2 → v3: XP, level and tricky times kept, stored schema_version 3.
New backlog items: BUG-0017 (S4, Otto's bubble at 320 px 200%), ENH-0037 (value 2, explain fast taps on the result).
Blockers / needs from human: none for the release (policy B met). Native nb check of Otto's lines welcome (listed in the report).
Retro note: stubbing the progress response to put chosen times on the tricky list let me check exact nb wordings in the real UI without writing data; the host's memory is now the limit for back-to-back full e2e runs.

## Handoff — devops-engineer — v0.7.0 release bookkeeping (TASK-0045 filed)
Outcome: done. v0.7.0 (`1e2a391`, tag `v0.7.0`) has been live on production since 2026-12-04 (Deploy production run 47369978818). Policy B: QA GO (`team/test-reports/2026-12-03-sprint-02-regression.md`), 0 open S1/S2.
CI smoke: the "Smoke test production" job in run 47369978818 was cancelled at its 10-min timeout during `npx playwright install --with-deps chromium` (slow Ubuntu apt mirror); it never ran the tests. Release guard and deploy were OK. I did not re-run the smoke job (I could not confirm that a re-run cannot redeploy), so the smoke was run locally instead.
Local smoke 2026-12-07: `BASE_URL=https://skillquest.eikeli.workers.dev EXPECTED_VERSION=1e2a391 npx playwright test --project=smoke --grep @smoke`: 11/11 passed. curl: `/api/health` `{"status":"ok","db":"ok","version":"1e2a391"}`; CSP, HSTS, nosniff, Referrer-Policy: no-referrer, X-Frame-Options: DENY present; `http://` returns 301 to `https://`. `admin-access.yml` not run. No migration files changed since v0.6.0.
Changed: `CHANGELOG.md` (`## [0.7.0] - 2026-12-04` under an empty `[Unreleased]`; added the missing TASK-0038 nb-wording line (Changed) and BUG-0016 (Fixed, dev-only)); `docs/runbook.md` (Release history row v0.7.0; Roll back: "planned as v0.7.0" now "v0.7.0"); `team/backlog/TASK-0045.md` (new); this log.
Tests: production smoke 11/11 (local); prettier clean on CHANGELOG.md and runbook.
New backlog items: TASK-0045 (effort S: make the staging and production smoke jobs in `_deploy.yml` robust against a slow apt mirror).
Blockers / needs from human: none.
Retro note: the deploy and the smoke check are separate jobs, so a broken smoke job cost the check but not the release; installing browsers from apt in each smoke run is the weak point (TASK-0045).

## Handover — scrum-master — 2026-12-07 (sprint 02 closed; moving to a cloud session)
- Sprint 02 is closed: see `review.md` and `retro.md`. Production runs v0.7.0 (1e2a391), with smoke 11/11.
- Main is clean and nothing is running. No open branches need merging.
- Stray remote branches can be deleted later: `feat/ENH-0012-points`, `docs/ENH-0012-points`, `feat/ENH-0027-otto-game`, `docs/ENH-0027-otto-game`, `chore/TASK-0038-nb-wording`.
- **Next step: sprint 03 planning.** Capacity is 20.
  - Run `python3 scripts/backlog.py plan --capacity 20 --write` and use the review's "Input for sprint 3 planning".
  - The stakeholder priorities are ENH-0008 and ENH-0018 (admin), ENH-0035 (rewards), ENH-0036 (French), ENH-0030 (sounds), and a new game.
  - The stakeholder wants working apps out fast. Docs are secondary (WORKING_AGREEMENT "Ship first, docs later").
  - Present the proposal in the standard format and wait for approval.
- The stakeholder is non-technical and writes in Norwegian. Answer in plain Norwegian, and keep messages short.

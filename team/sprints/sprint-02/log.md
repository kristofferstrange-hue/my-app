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

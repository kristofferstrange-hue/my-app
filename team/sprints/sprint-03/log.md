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

## Handoff — developer — ENH-0036
Outcome: done (in-review), branch `feat/ENH-0036-french`
Changed: migrations/0003_language_fr.sql (+ src/worker/db/migration-0003.test.ts, MIGRATION_TEST_DB binding in vitest.config.ts); src/shared/i18n/locales.ts (fr, OFFERED_LOCALES, pickerLocales, appCatalogLocales); src/client/i18n/fr/*.json; switcher + settings picker; app catalog type/check (src/apps/types.ts, check.ts: fr optional per app until offered); e2e/i18n.spec.ts, e2e/language.spec.ts; CHANGELOG; runbook note
Tests: lint, typecheck, build green; npm test 905/905 + scripts 46/46; e2e i18n+language desktop 35/35. Migration test fails as expected on a naive rebuild (sessions/progress/results lost); wrangler local run on seeded data: same counts
Hidden flag: French not in OFFERED_LOCALES; ENH-0041 adds it, and the catalog test then demands fr in every app (tell-time, math). Admin form already offers Français (lists all LOCALES) = QA path on staging
French strings for TASK-0046: src/client/i18n/fr/*.json (114 strings, en/ alongside). Tell-time game text and result screen stay English in fr until ENH-0041
New backlog items: none
Blockers / needs from human: none. Before merge: devops/QA compare row counts on staging after 0003 (no Cloudflare access here); note a Time Travel restore point before production
Retro note: the row-count test passed on a wrong drop order too (backups save it); sabotaging with the naive rebuild proved the test really detects the cascade

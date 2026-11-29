# Test report: Otto, the wrong-answer explanation, phone layout and session end (sprint 02)

| | |
|---|---|
| Date | 2026-11-29 23:00 |
| Tester | qa-engineer |
| Environment | staging https://skillquest-staging.eikeli.workers.dev (`/api/health` version `48c40c1`, then `639f491`); local `CI=1` (`vite preview` build, `E2E_PORT=4377`, own `CLOUDFLARE_DEV_REGISTRY_PATH`) for signed-in flows |
| Commit | `639f491` on main (CI run 46313200291 and Deploy staging run 46313200367 both green). The local runs used `2895370`, which has the same app code as `639f491` (only `team/` files differ). |
| Items under test | ENH-0013, ENH-0022, ENH-0028; added mid-run: BUG-0010, BUG-0006, BUG-0007, BUG-0009, ENH-0026 |
| **Verdict** | **GO** for these eight items (all `done`). There are no open S1/S2 bugs. Tell the time stays on its release hold until ENH-0032 lands (see Risks). |

## Summary
Otto, the mascot (ENH-0022/0028), and the "How to read it" explanation after a wrong answer
(ENH-0013) meet every acceptance criterion in en and nb at 320, 375 and 1280 px, with 200% text,
reduced motion, keyboard only and axe. The session-end, "New!" and phone-layout fixes also pass on
staging and in local CI runs. One new usability bug (BUG-0012, S3): on phones up to 375×667 the
labelled clock is scrolled out of view when the explanation appears. Nothing blocks a release.

## Automated results
| Suite | Command | Passed | Failed | Skipped | Duration |
|---|---|---|---|---|---|
| Unit, component, integration, scripts | `npm test` | 737/737 Vitest (52 files) + script tests green | 0 | 0 | ~2 min |
| Build | `npm run build` | OK (main JS 140.02 kB gzip) | | | |
| E2E full, local | `CI=1 E2E_PORT=4377 npx playwright test --project=desktop-chromium --project=mobile-chromium --project=tablet-chromium` | 315 (+9 flaky, passed on retry) | 0 | 18 | 13.9 min |
| E2E re-run of the item specs, local, no retries | `CI=1 E2E_PORT=4377 npx playwright test e2e/session-ended.spec.ts e2e/tell-time.spec.ts e2e/layout.spec.ts e2e/home-new.spec.ts e2e/mascot.spec.ts` (3 projects, `--retries=0`) | 66 | 0 | 0 | 2.3 min |
| Smoke, staging `48c40c1` | `BASE_URL=<staging> npm run test:smoke` | 11 | 0 | 0 | 26 s |
| Smoke, staging `639f491` | `BASE_URL=<staging> EXPECTED_VERSION=639f491 npm run test:smoke` | 11 | 0 | 0 | 21 s |
| E2E signed out, staging `48c40c1` | `mascot a11y csp i18n` specs, desktop + mobile | 34 | 0 | 8 (sign-in) | 1.8 min |
| E2E signed out, staging `639f491` | `layout session-ended home-new mascot a11y i18n setup` specs + QA probes, 3 projects | 123 | 0 | 99 (sign-in/local-only) | 4.5 min |
| QA exploratory probes (temporary spec, not committed) | local `CI=1`, desktop project with per-test viewports | 42 | 0 | 0 | ~2 min |

About the 9 flaky tests in the full local run: 7 of them failed on first attempt with `ENOENT`/`EPERM`
on trace files under `test-results/`. My own staging runs in the same worktree caused this:
Playwright clears `test-results/` when a run starts. The other two were timeouts under load: the
`session-ended.spec.ts:16` radio check, and `tell-time.spec.ts:221` level 4→5 (admin sign-in wait,
the known BUG-0004 window). All 66 tests of those specs then passed in isolation with no retries.
None of this is a product defect, so nothing was filed. Lesson: never run two Playwright runs in one
worktree at once.

Staging signed-in flows were not run because the staging QA credentials live in `.env`, which I may
not read. Every signed-in check ran on the local CI build of the same code instead.

## Acceptance verification
| Item | Criterion | Result | Evidence / note |
|---|---|---|---|
| ENH-0013 | Wrong pick: hands highlighted with labels and colour, correct time in words | PASS | `data-highlight=true`; "hour"/"minutes" and "time"/"minutter" written on the hands (`aria-hidden`), inside the clock box at 320 px; "Not quite. The right answer is: twenty-five to one" |
| ENH-0013 | Rule category, 1–2 sentences, in my language | PASS | en Q1 12:35 "The long hand needs 25 more minutes to reach the 12. We say twenty-five to one."; nb 11:52 "... mangler 8 minutter på å nå 12. Vi sier åtte på tolv."; nb 3:00 "Når den lange viseren står på 12, er det hel time. Vi sier klokka tre."; en 12:15 quarter past twelve (12 → 1 roll-over: "between 12 and 1, closer to 12") |
| ENH-0013 | Every minute has a category, en+nb text | PASS | `explain.test.ts`, `explain.property.test.ts` (720 times × 2 locales) in the 737 |
| ENH-0013 | No auto-advance, Got it ≥ 44 px, keyboard, `aria-live="polite"` | PASS | Got it 128×53 / 135×53 px at 320 px, focused; still there after 1.5 s; Space advances. A wrong pick on Q10 shows Got it, which then opens the result screen ("You got 8 of 10", focused). The status region is `role=status` `aria-live=polite`, and its accessibility tree reads feedback, title, two hand sentences and the rule. The clock name stays "Analog clock" (no answer leak). axe clean at 320 px en/nb |
| ENH-0013 | Right answer: no explanation | PASS | `tt-why` count 0 on all 16 right answers |
| ENH-0022 | Picked character, original, inline SVG only, CSP green | PASS | Otto the otter; `<svg viewBox="0 0 120 120">`, 0 `style` attributes, 0 `<image>`; /login made 9 requests, 0 foreign; CSP fixture (auto in every test) 0 violations across all staging runs |
| ENH-0022 | 4 distinct moods in shape and pose | PASS | Rendered at 160 px: idle (arms down), cheer (both arms up, closed happy eyes, sparkles), help (paw at chin, raised brow, "?" bubble), wave (one paw up, motion lines) |
| ENH-0022 | Crisp 48–160 px, fixed aspect ratio | PASS | width = height attributes on a square viewBox; 96 px on pages, 160 px render sharp |
| ENH-0022 | Gentle animation ≤ 600 ms, none with reduced motion | PASS | `getAnimations`: settle 450 ms + wave 600 ms, help tilt 500 ms, 1 iteration each, transform only. `reducedMotion: reduce` gives 0 animations; toggling it live drops `mascot--animate` |
| ENH-0022 | Decorative by default, `label` gives role=img + name, parity | PASS | `aria-hidden="true"` `focusable="false"` on every page; never a Tab stop; label/parity in `Mascot.test.tsx` and the i18n parity test |
| ENH-0022 | ≤ ~10 kB gzip | PASS (not re-measured) | Tech-lead measured +2.3 kB JS / +0.35 kB CSS |
| ENH-0022 | docs "Using the mascot" | PASS | `docs/development.md` |
| ENH-0028 | /login: Otto waves with "Ahoy! Sign in to set sail." / "Ohoi! Logg inn og sett seil." | PASS | Staging, en and nb. Otto sits under the heading, not beside it (accepted at review) |
| ENH-0028 | / greets by username above the games | PASS | "Ahoy, qa-a-very-long-name1!" / "Ohoi, ..." above "Your games", 20-character name wraps inside the bubble |
| ENH-0028 | Wrong PIN → help, error unchanged | PASS | Also a too-short PIN gives help; "Wrong username or PIN. Try again." unchanged |
| ENH-0028 | 375 px, 200% text: no overlap, no sideways scroll | PASS | /login (staging) and / (local) at 320, 375, 1280 px, 100%/200%, en/nb: 0 overlaps with h1, language buttons, form/alert, games heading; scrollWidth = clientWidth |
| ENH-0028 | Reduced motion: no wave | PASS | as ENH-0022 |
| ENH-0028 | Screen reader: picture decorative, line normal text | PASS | Accessibility tree for /login main: group Language, heading, `paragraph: Ahoy! Sign in to set sail.`, form; no image node |
| ENH-0028 | No new requests, bundle ≤ ~10 kB | PASS | as ENH-0022 |
| ENH-0028 | en/nb parity | PASS | parity unit test |
| BUG-0010 | /apps/tell-time 375 px 100%/200%: h1 and language buttons apart | PASS | 375/100: group y 12–56, h1 y 64; 375/200 and 320/200: group ends 260, h1 starts 276; no sideways scroll |
| BUG-0010 | Desktop looks as before | PASS (accepted change) | Buttons at the right edge of the content column (review decision 1) |
| BUG-0010 | Buttons ≥ 44 px, focus order language then game | PASS | 44/44 px (88/132 at 200%); Tab: English, Norsk (bokmål), then the answer options |
| BUG-0010/0006/0007 | Regression spec | PASS | `layout.spec.ts` 3 projects, local and staging (signed out), including the earlier red `/setup` nb 320 px case |
| BUG-0006 | /login, /, /admin 375 px 200%: heading vs language buttons | PASS | staging (/login) + local (/, /admin) |
| BUG-0007 | No sideways scroll on /login, /admin, /, /settings, /setup, /apps/tell-time | PASS | Mid-word breaks such as "Innstilling/er" at 200% are accepted (review decision 2) |
| BUG-0009 | Any 401 AUTH_REQUIRED → /login with message | PASS | `session-ended.spec.ts`; probe: cookie removed before the last answer of a round, so the result POST gets 401 → /login with "Du må logge inn først." |
| BUG-0009 | One handler, page workarounds removed | PASS | `src/client/api.ts` + `session.tsx`; no `onSignedOut` left in `src/client` |
| BUG-0009 | Wrong PIN is not a session end | PASS | spec test 3 + my wrong-PIN probes show only the form message |
| BUG-0009 | Lost round: no uncaught error | PASS | `pageerror` empty; the console shows only the browser's network "401" line |
| ENH-0026 | Never played: `played:false`, `lastPlayedAt:null`, "New!" | PASS | API + "Nytt!" card |
| ENH-0026 | 0-correct round counts as played | PASS | `home-new.spec.ts` |
| ENH-0026 | lastPlayedAt moves with a new result | PASS | `...36.614Z` → `...37.891Z` |
| ENH-0026 | Client uses `played`; contract documented | PASS | `docs/architecture.md` section 2 |

## Exploratory testing
- Charters covered: Otto on /login and / at 320/375/1280 px, en/nb, 100%/200% text; wrong-PIN and
  form-mistake moods; live reduced-motion switch; keyboard order and the accessibility tree; network
  requests and CSP; a wrong answer by keyboard at 320 px with reduced motion (Q1 and the last
  question); visibility of the explanation and the clock on 320×568, 375×667, 390×844, 412×915 and
  820×1180; the session ending during a round; "New!" timestamps; the game header at 320/375/1280.
- Observations:
  - **BUG-0012 (S3):** after a wrong answer, focus scrolls to Got it. The labelled clock is then 0%
    visible at 320×568 and 375×667, 55% at 390×844, 83% at 412×915 and 100% on a tablet. The text
    explains hands the kid cannot see without scrolling up.
  - Otto stays in "help" after the kid starts retyping the PIN. The AC are silent on this, so it is
    not filed.
  - At 320 px with 200% text, the /login `h1` stays 36 px (`min(2.25rem, 11.25vw)` cap from BUG-0007)
    and so is smaller than the body text. It is still large, and it was accepted as part of the
    reflow fix, so it is not filed.
  - nb wording: "På norsk sier vi halv til neste time: halv fire." reads a little stiff. Passed to
    the native-speaker check in TASK-0038 (note added); not a bug.
  - No æøå usernames are possible (`[a-z0-9_-]`); æøå in the UI (Skjønner!, Språk, Nivå) render
    correctly.

## Non-functional
| Check | Tool | Result |
|---|---|---|
| Accessibility | axe (`expectNoA11yViolations`) on /login (+errors, wrong PIN, nb), /, /settings, /admin, the game with explanation at 320 and 375 px | 0 serious/critical |
| Reduced motion | Playwright `reducedMotion` + `getAnimations` | 0 running animations (Otto and the game) |
| CSP / third parties | `cspViolations` fixture, request log | 0 violations, 0 foreign requests |
| Security headers / HTTPS | `curl -sI --ssl-no-revoke`, smoke | CSP `default-src 'self'` (no inline), HSTS, nosniff, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, Referrer-Policy, Permissions-Policy; http → https 301 |
| Performance | Lighthouse | Not run (no Lighthouse in this batch, TASK-0027). Otto adds no requests |

## Findings filed
| ID | Type | Severity/Value | Title |
|---|---|---|---|
| BUG-0012 | bug | S3 | After a wrong answer on a phone, the explanation is shown but the clock with the labelled hands is scrolled out of view |
| TASK-0041 | task (by tech-lead, on request) | S effort | e2e: make local layout checks catch Linux-font overflow |
| TASK-0042 | task (by tech-lead, on request) | S effort | Docs: add e2e/tell-time.spec.ts to the testing.md harness layout |

## Risks / not tested
- Signed-in flows were not run on staging (no access to the staging QA credentials). They ran on a
  local production build of the same code.
- No real screen reader (NVDA/VoiceOver) or WebKit/iOS pass; the accessibility tree and axe only.
- Lighthouse not run.
- ENH-0031 (levels 4–5) was not verified (out of scope, 2 AC gaps, release hold until ENH-0032). Nothing broken
  was seen: the level 4→5 e2e passes locally, and the seed learner plays at a high level without errors.
- The tech-lead's review notes say `e2e/home-new.spec.ts` depends on the current result shape;
  ENH-0031/0032 work must keep it green.

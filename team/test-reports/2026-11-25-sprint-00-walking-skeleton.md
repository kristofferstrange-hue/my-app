# Test report — walking skeleton on staging — sprint 00

| | |
|---|---|
| Date | 2026-11-25 13:40 |
| Tester | qa-engineer |
| Environment | staging — https://skillquest-staging.eikeli.workers.dev |
| Commit | `aa81b59` on `main` (`/api/health` reports `"version":"aa81b59"`, matches) |
| Items under test | TASK-0002 (AC5: works on the public staging URL), TASK-0003 (AC4: first staging test report) |
| **Verdict** | **GO** (to promote the walking skeleton to production; the first production release still needs the human's explicit "go") |

## Summary
In plain words: the first version of the app (a "Hello" page plus a health check that proves the
database is connected) works on the public staging address on desktop, phone and tablet sizes. All
33 automated checks passed (8 unit/integration, 3 smoke, 21 end-to-end). Nobody is blocked.
Two small problems came up and are filed: the site also opens over unencrypted `http://` (BUG-0002, S3), and
there is no browser tab icon (BUG-0003, S4). Neither blocks this release, because the page holds no
personal data and has no login yet. BUG-0002 and the security headers (TASK-0008) **must** be fixed
before login (ENH-0002) reaches production.

## Automated results
All commands were run from the repo root on Windows (Git Bash) with `NODE_OPTIONS=--use-system-ca`, after `rm -rf node_modules && npm ci` (0 vulnerabilities).

| Suite | Command | Passed | Failed | Skipped | Duration |
|---|---|---|---|---|---|
| Unit + component + worker integration (local) | `npm test` | 8 | 0 | 0 | 3.1 s |
| Smoke (staging) | `BASE_URL=https://skillquest-staging.eikeli.workers.dev EXPECTED_VERSION=aa81b59 npm run test:smoke` | 3 | 0 | 0 | 7.6 s |
| Smoke negative check (staging) | same, with `EXPECTED_VERSION=deadbee --retries=0` | expected fail | exit code 1 | – | – |
| E2E (staging), desktop + mobile + tablet, incl. a11y, routing, hello and smoke specs | `BASE_URL=https://skillquest-staging.eikeli.workers.dev npm run test:e2e` | 21 | 0 | 0 | 18.1 s |

E2E breakdown: 7 tests per project (`desktop-chromium`, `mobile-chromium`, `tablet-chromium`):
hello page, routing x2 (SPA fallback, API JSON 404), a11y (axe), smoke x3. Every spec is read-only. No data was written to staging.

## Acceptance verification
| Item | Criterion | Result | Evidence / note |
|---|---|---|---|
| TASK-0002 | AC1: `/` shows the app-name page with "Hello" rendered by React | pass (staging) | `hello.spec.ts` + smoke on 3 viewports; title and h1 are `SkillQuest` |
| TASK-0002 | AC2: `/api/health` 200 `{status:ok, db:ok, version}` | pass (staging) | smoke + curl: `{"status":"ok","db":"ok","version":"aa81b59"}`, `application/json` |
| TASK-0002 | AC3: D1 failure gives 503 degraded | pass (local integration only) | `src/worker/routes/health.test.ts` in `npm test`; can't be triggered on staging without breaking it |
| TASK-0002 | AC4: SPA fallback and JSON 404 | pass (staging) | `routing.spec.ts` on 3 viewports; curl `/api/x`, `/api/`, `/api/%C3%A6`, `/api/health/extra`, `POST /api/health` all give 404 `{"error":{"code":"NOT_FOUND"}}` |
| TASK-0002 | **AC5: works on the public staging URL after merge to main** | **pass** | staging serves `aa81b59` (latest main); smoke 3/3, e2e 21/21 |
| TASK-0002 | AC6: tests exist (worker, e2e, smoke health re-enabled) | pass | health smoke runs as `test` (not fixme) and passes |
| TASK-0003 | AC1: `docs/testing.md` covers levels, tools, where things run, test data | pass | reviewed |
| TASK-0003 | AC2: `BASE_URL=<url> npm run test:smoke` checks health and `/`, non-zero on failure | pass | 3/3 on staging; wrong `EXPECTED_VERSION` gives exit 1 |
| TASK-0003 | AC3: `test:e2e` on desktop / mobile / tablet projects, smoke in `e2e/smoke/` tagged `@smoke` | pass | 21/21 across the three projects; the smoke project picks only the 3 `@smoke` tests |
| TASK-0003 | **AC4: first staging test report with GO/NO-GO** | **pass** | this report |
| TASK-0003 | AC5: axe check on the hello page | pass (staging) | `a11y.spec.ts`: no serious or critical violations on 3 viewports |

## Exploratory testing
- Charters covered: phone viewport load, unknown paths (SPA and API, including unicode/æøå), console
  and network errors, keyboard, plain HTTP, security headers.
- Observations:
  - **Phone viewport:** at 375x667 (iPhone SE size, touch) and Pixel 7 (412x915) the page loads in about 0.4 s,
    with no horizontal scroll (`scrollWidth == clientWidth`) and a correct viewport meta tag.
  - **Console / network:** no console errors or warnings and no uncaught page errors on any of the 3 viewports. The page makes 3
    requests, all same-origin, with no 4xx/5xx and no third-party requests.
  - **Unknown SPA paths:** `/foo`, `/deep/nested/path?x=æøå` and `/%C3%A6%C3%B8%C3%A5` all return 200 `text/html`
    with the app heading.
  - **Unknown API paths:** JSON 404 `NOT_FOUND`, as listed above. Two edge cases are worth knowing, but neither
    is a bug: `/api` with no trailing slash and `/API/x` (upper case) are treated as SPA paths and return HTML. Only
    `/api/` and below count as the API. Tech-lead may want to tighten `/api` exactly when routing grows.
  - **Keyboard:** the hello page has no interactive elements yet, so Tab keeps focus on `body`. That is expected, and there's no trap.
  - `<html lang="en">` is present.
  - **Plain HTTP:** `http://skillquest-staging.eikeli.workers.dev/` returns 200 and does not redirect to HTTPS. Filed as BUG-0002.
  - **Favicon:** `/favicon.ico` returns the HTML page (`200 text/html`) and there is no `<link rel="icon">`. Filed as BUG-0003.

## Non-functional
| Check | Tool | Result |
|---|---|---|
| Accessibility | axe (`@axe-core/playwright`, WCAG 2.1 A/AA) | pass: 0 serious/critical on desktop, mobile and tablet |
| Accessibility | Lighthouse | not run (see Risks) |
| Performance | Playwright timing (Lighthouse not run) | `load` in about 0.4 s on desktop and mobile viewports from Oslo (Cf-Ray OSL); 3 requests |
| HTTPS | curl | valid TLS on https. Plain http is **served, not redirected** (BUG-0002) |
| Security headers | `curl -sI` on `/` and `/api/health` | **none of** CSP, HSTS, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, X-Frame-Options/frame-ancestors. Only Cloudflare defaults (`Server`, `Cf-Ray`, `NEL`, `Report-To`, `Alt-Svc`). `/` has `Cache-Control: public, max-age=0, must-revalidate`. Recorded only, because TASK-0008 covers this (note added there) |
| Broken links / assets | Playwright response log | no 4xx/5xx while loading `/` |

## Findings filed
| ID | Type | Severity/Value | Title |
|---|---|---|---|
| BUG-0002 | bug | S3 (raise to S1 if still open when login ships) | Site opens over plain http:// without switching to secure https:// |
| BUG-0003 | bug | S4 | Browser tab shows no app icon (favicon.ico returns the HTML page) |
| TASK-0008 | note | – | Header baseline recorded on the existing item (no duplicate filed) |

## Risks / not tested
- **Lighthouse** (performance and a11y scores) was not run: fetching and running the Lighthouse package was blocked in this
  environment. It should run in the first sprint regression that has real pages (login), or get added to CI.
- **WebKit / Safari (iPad, iPhone)** was not tested. The manual pass is planned for the sprint regression (docs/testing.md section 7).
- **D1-down 503 path** was verified only by local integration tests, not on staging (on purpose).
- **Security headers and the HTTP redirect are missing.** That's acceptable for a static "Hello" page with no data. It is
  **release-blocking for ENH-0002 (login)**.
- No auth, i18n or game features exist yet, so the high-risk areas in docs/testing.md are not exercised by this release.

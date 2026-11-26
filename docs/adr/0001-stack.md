# ADR-0001: Application stack

- **Status:** accepted
- **Date:** 2026-11-25
- **Decider:** tech-lead (hosting details and CI/CD in ADR-0002, devops)

## Context

We are building a gamified learning web app for kids aged 10 to 14 (see `team/PRODUCT.md`).
The constraints that shape the stack:

- **Hosting:** Cloudflare, free tier only. Free Workers limits are 100k requests/day and
  **10 ms CPU per request**. Free D1 limits are 5 GB storage, 5M rows read/day and 100k rows
  written/day. Free KV allows only 1k writes/day. Static assets are free and unlimited.
- **Users:** one family, a handful of accounts. Load is tiny, so correctness and simplicity
  matter more than scale.
- **Auth:** username + PIN. No open sign-up, but people can submit account requests that an
  admin approves. PINs are stored hashed and logins are rate-limited. No personal data.
- **i18n:** per-user UI language, English (`en`) and Norwegian bokmål (`nb`). All UI strings
  and game content must be translatable.
- **Extensibility:** learning apps ("games") must plug in as modules.
- **Team:** small autonomous agent team. Everything must run locally with Node alone
  (`npm install && npm run dev`), and must be easy to test with unit tests and Playwright e2e tests.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **A. One Cloudflare Worker with static assets: React SPA (Vite) + Hono API + D1** | One deployable unit and one URL. No CORS. `@cloudflare/vite-plugin` runs the real Workers runtime in `vite dev`. D1 is SQLite, which suits relational data (users, requests, progress). Everything is free-tier. Hono is small and well documented and has first-class Workers support. | The SPA needs client-side routing and a login redirect. The 10 ms CPU limit constrains PIN hashing (see below). |
| B. Cloudflare Pages (static) + Pages Functions + D1 | Similar capabilities. | Cloudflare now steers new projects to Workers with static assets. Two config styles. Functions routing is less flexible than Hono. |
| C. Full-stack SSR framework (Remix/React Router v7, SvelteKit, Astro) on Workers | SSR, built-in loaders/actions. | More concepts and a bigger framework surface for a small app. Adapter quirks on Workers. SSR adds CPU per request on a 10 ms budget. |
| D. KV instead of D1 | Simple key-value. | 1k writes/day on the free tier is too low for progress and attempt logging. Eventual consistency complicates rate limiting and sessions. |
| E. Non-Cloudflare host (Render/Fly) + Postgres | Familiar Node server. | Violates the "Cloudflare free tier only" constraint. |

## Decision

**Option A: TypeScript everywhere, with one Cloudflare Worker that serves the React SPA as static
assets and a Hono JSON API under `/api/*`, backed by one Cloudflare D1 database per environment.**

| Concern | Choice |
|---|---|
| Language | TypeScript (strict), Node 22 LTS for tooling |
| Frontend | React 19 + Vite (SPA, `assets.not_found_handling = "single-page-application"`). Routing: a small History API helper (`src/client/router.ts`) until the trigger in Amendment 1, then React Router |
| API | Hono on Cloudflare Workers, routes under `/api/*` (`run_worker_first` for `/api/*`) |
| Validation | Pure, dependency-free validators in `src/shared/`, used by both the API and the client. Zod once the trigger in Amendment 1 is reached |
| Database | Cloudflare D1 (SQLite). Plain SQL migrations in `migrations/`, applied with `wrangler d1 migrations apply`. A thin typed repository layer in `src/worker/db/`, with no ORM in v1. |
| Build/dev | Vite + `@cloudflare/vite-plugin`. `wrangler` for deploy and D1. Config in `wrangler.jsonc` with `env.staging` and `env.production`. |
| Unit tests | Vitest for pure logic (clock math, scoring, i18n parity) and for React components with Testing Library + jsdom |
| API/integration tests | Vitest with `@cloudflare/vitest-pool-workers`, which runs against a real local D1 in Miniflare |
| E2E | Playwright against `npm run dev` locally and against `BASE_URL` for staging/prod smoke tests |
| Lint/format | ESLint (typescript-eslint) + Prettier |
| i18n | `i18next` + `react-i18next`, with typed resources. JSON catalogs per language per namespace. |

### Auth and sessions

- **PIN format:** 4 to 8 digits. **Username:** 3 to 20 characters `[a-z0-9_-]`, stored lowercase,
  unique. It is a nickname, not a real name, and the UI says so.
- **PIN hashing:** WebCrypto `PBKDF2-SHA256` with a per-user 16-byte random salt and a
  **server-side pepper**. The pepper is the Worker secret `PIN_PEPPER`, never in D1 or the repo.
  The input key is `HMAC-SHA256(PIN_PEPPER, pin)`. The stored format is
  `pbkdf2-sha256$<iterations>$<salt_b64>$<hash_b64>`, so we can raise iterations later and
  rehash on the next successful login.
  - Why the pepper: a 4 to 8 digit PIN space is tiny (10^4 to 10^8), so no iteration count stops
    an offline brute force of a leaked DB. The pepper makes a DB-only leak useless. Online guessing
    is stopped by rate limiting.
  - The iteration count is a config constant tuned to the 10 ms free-tier CPU budget. Workers caps
    PBKDF2 at 100,000 iterations. We start at **100,000 if a measurement on staging fits the budget,
    otherwise the highest multiple of 10,000 that does** (measured in the login item). bcrypt/argon2
    in JS/WASM would blow the CPU budget, so we do not use them.
  - Comparison is constant-time: compare digests of the derived bits.
- **Sessions:** a 32-byte random token (`crypto.getRandomValues`), base64url, sent as cookie
  `sid` with `HttpOnly; Secure; SameSite=Lax; Path=/`. Only `SHA-256(token)` is stored in the D1
  `sessions` table, so a DB leak does not leak live sessions. Sessions use a sliding expiry of
  30 days and are refreshed at most once a day to save writes. Logout deletes the row. Deleting a
  user or changing their PIN deletes their sessions.
- **CSRF:** `SameSite=Lax` cookie, plus every state-changing `/api` request must be
  `Content-Type: application/json` and pass an `Origin` check against the deployment's own origin.
- **Authorization:** `users.role` is `learner` or `admin`. Hono middleware `requireUser` and
  `requireAdmin` guard routes. Every admin endpoint is checked server-side, never only in the UI.
- **Rate limiting (D1-based, works on any plan):** table `login_attempts` (key, window start, count).
  - Per username: 5 failed attempts per 15 minutes locks login for that username for 15 minutes.
  - Per client: 20 failed attempts per 15 minutes. The client key is
    `HMAC(PIN_PEPPER, CF-Connecting-IP + date)`, so raw IPs are never stored, and rows older than
    24 h are purged.
  - Responses are generic ("wrong username or PIN") with no user enumeration, and the response
    for a locked account is the same 429 whether or not the user exists.
  - Account requests: at most 3 per client key per hour, and at most 20 pending requests globally.
  - We do not use the Workers Rate Limiting binding. It is per-location and eventually consistent,
    and D1 keeps the logic testable locally. We may revisit this in a later ADR.
- **First admin:** *Superseded for staging/production by [ADR-0003](0003-admin-bootstrap.md)
  (one-time setup codes), because the pipeline-generated pepper is unknown to everyone.* Original
  plan: created by the script `npm run admin:create -- --env <local|staging|production>`.
  It prompts for username and PIN, hashes them locally with the same code and the pepper from
  `.env` or the environment, and inserts with `wrangler d1 execute`. There is no bootstrap HTTP
  endpoint.
- **Account requests** store username, PIN hash (hashed at submit time, so the plain PIN is never
  stored) and preferred language. Approve copies them into `users`. Reject deletes the request.
  Requests expire after 30 days.

### i18n

- Supported locales are `en` and `nb`, declared in `src/shared/i18n/locales.ts`. The fallback is `en`.
- Catalogs live in `src/client/i18n/<locale>/<namespace>.json` (namespaces: `common`, `auth`,
  `admin`). Each learning app ships its own namespace in `src/apps/<appId>/i18n/<locale>.json`,
  registered under the namespace `app.<appId>`.
- The active language is `users.language`. Before login (login and request-account pages) the
  language comes from a `lang` cookie, then `navigator.language`, then `en`, with a switcher on
  the page.
- A **parity unit test** fails CI if any key exists in one locale but not the other, or if a
  value is empty. TypeScript module augmentation gives typed `t()` keys.
- Game content (questions, feedback text, level names) uses translation keys with interpolation,
  never hard-coded strings. Times are formatted per locale ("half past three" vs "halv fire"),
  and that wording lives in app-specific code, not generic `Intl`, because "halv fire" style
  phrasing is part of what is being taught.
- API errors return stable error **codes** (e.g. `AUTH_INVALID`, `RATE_LIMITED`), and the client
  translates them. The server never returns user-facing prose.

### Learning-app module contract

Each learning app is a folder `src/apps/<appId>/` that exports a manifest and is listed once in
`src/apps/registry.ts`. Adding an app means adding the folder and one registry line, with no
changes to core routes, tables or the landing page. The interface is in `docs/architecture.md`
(section "Learning-app module interface"). In short:

- `manifest.ts`: `id`, `version`, `titleKey`, `descriptionKey`, `icon`, `i18n` catalogs,
  `loadClient: () => import('./client/App')` (lazy-loaded so each game is its own chunk).
- `server.ts`: `resultSchema` (Zod, see Amendment 1) and a pure `applyResult(progress, result) => progress`
  reducer, so the server owns scoring and progress, and can bound or validate what the client
  claims.
- Progress is stored generically in `app_progress` (one JSON blob plus `xp` and `level` per user
  per app) and `app_results` (an append-only log of finished rounds). The schema is versioned by
  the manifest `version`.

## Consequences

- One Worker per environment (`<app>-staging`, `<app>`), each with its own D1 database. ADR-0002
  (devops) records names, CI/CD and free-tier limit monitoring.
- Secrets per environment: `PIN_PEPPER` (Worker secret, with a different value per environment).
  Locally it lives in `.dev.vars` (gitignored). **Rotating the pepper invalidates all PINs**, so
  the runbook must say so.
- The CPU budget is the main technical risk. PBKDF2 iterations must be measured, and heavy work
  (e.g. generating many questions) runs on the client, not the Worker.
- No SSR. The SPA shows a loading state until `/api/me` resolves. That is fine for this audience.
- Server-side scoring means games send structured results (answers and timings), not a final
  score. This is a little more work per game, but cheating is harder and the progress model stays
  consistent.
- Plain SQL with no ORM keeps dependencies low. If the schema grows a lot, revisit with
  Drizzle (new ADR).
- Everything runs locally with `npm install && npm run dev`, with no Docker and no Cloudflare
  account. Only deploys need the account.

## Amendment 1 (2026-11-26, tech-lead, ENH-0002 review): no Zod or React Router yet

**Context.** ENH-0002 (login) needed input validation and two client routes. Neither Zod nor
React Router was a dependency, and the developer could not edit `package.json` in that parallel
batch. The branch uses hand-written validators in `src/shared/auth.ts` (two regexes and one
function, unit tested) and a 30-line History API helper in `src/client/router.ts` (`usePath`,
`navigate`).

**Decision.** Accept both for now. The principle of the original decision stays: one set of
validation rules in `src/shared/`, run on the server (authoritative) and in the client (UX only).
The library is an implementation detail. For two flat string fields it adds a dependency and
bundle size without adding safety.

**Triggers.** Whichever comes first, handled in that item, which then owns `package.json`:
- **Zod:** the first nested or object-shaped request body, or the first learning-app
  `resultSchema`. From then on every new body schema uses Zod, and the login validator is
  migrated in the same item so there is only one style.
- **React Router:** the first route with a path parameter, a nested layout, a route guard beyond
  signed-in/signed-out, or more than four top-level routes (expected with the admin pages).

**Rules until then.** Validators are pure functions without `any`. They reject non-strings,
return every invalid field, and have a unit test for each rule. The server never trusts client
validation. `navigate()` only takes app-internal path constants, never a value from the URL or
the API, so it cannot become an open redirect.

**Consequences.** No new dependencies today, and a small, bounded migration later.

## Amendment 2 (2026-11-26, devops, TASK-0018): PBKDF2 iterations measured on staging

**Context.** The Decision says to use 100,000 iterations if a staging sign-in fits the 10 ms
free-tier CPU budget, otherwise the highest multiple of 10,000 that does. The team target is a
p95 of at most 8 ms. Run
[45850410233](https://github.com/kristofferstrange-hue/my-app/actions/runs/45850410233) (a
temporary, staging-only workflow, since removed) deployed staging once per candidate with
`--var PBKDF2_ITERATIONS:<n>`. It confirmed the build via `/api/health`, then sent 19
unknown-user sign-ins (HTTP 401, one `dummyVerify` PBKDF2 run each) while
`wrangler tail --format json` was running. The CPU figure is the tail event's top-level
`cpuTime` field (integer ms; `wallTime` is next to it). Afterwards staging was redeployed from
main.

| Iterations | PBKDF2 sign-ins (n) | cpuTime p50 | p95 | max | exceededCpu |
|---|---|---|---|---|---|
| 100000 | 19 | 27 ms | 61 ms | 61 ms | 0 |
| 50000 | 27 (a) | 18 ms | 35 ms | 36 ms | 0 |
| 20000 | 20 (b) | 13 ms | 23 ms | 29 ms | 0 |
| 10000 | 19 | 6 ms | 15 ms | 15 ms | 0 |

p50 and p95 are nearest-rank, so with 19 samples p95 is the maximum. Wall time was 290 to
560 ms (mostly D1). (a) A tester was using staging during this window. The figures include
their 5 failed and 3 successful sign-ins and leave out 6 requests that do no hashing (400, 403,
429; 0 to 4 ms). (b) Includes one successful sign-in by the tester.

**Decision.** No candidate meets p95 ≤ 8 ms. `PBKDF2_ITERATIONS` stays **10000** for staging
and production. That is the lowest candidate and today's value, and its median (6 ms) is inside
the 10 ms budget. Every sign-in also does roughly 1 ms of other CPU work (HMAC client key, JSON,
D1 calls), so lowering the count below 10000 gains less than the numbers suggest. Going below
10000 is not done without a new decision, because it was not measured.

**Consequences.**

- Cloudflare did not stop any request: `exceededCpu` was 0 for all 91 recorded sign-in events, even at
  61 ms. The 10 ms free-plan limit is not enforced strictly per request. We still design to it
  and do not rely on that slack.
- The edge is about 2 to 3 times slower than the local Node reference (10000: 2.2 ms p50 on a
  laptop, 6 ms on staging), and it varies widely between requests. Use staging numbers, not
  local ones.
- A sign-in that rehashes after a raise costs the old count plus the new count once.
- Side effect on staging only: the tester's successful sign-ins during the 50000 window rehashed
  those staging accounts to 50000. Hashes are never rehashed down, so their sign-ins cost about
  18 ms CPU until the PIN is changed. Production was not touched.

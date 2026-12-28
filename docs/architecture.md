# Architecture

Owner: tech-lead. Decisions are recorded in `docs/adr/` (stack in [ADR-0001](adr/0001-stack.md),
hosting and CI/CD in ADR-0002 by devops). This document describes the **target v1 design**.
Sections marked *(planned)* are not built yet.

## 1. Overview

The whole system is **one Cloudflare Worker per environment**. It does two things:

- It serves the **React SPA** (built by Vite) as static assets. This is free and unlimited.
- It runs a **Hono JSON API** under `/api/*`, which talks to a **D1** (SQLite) database.

```mermaid
flowchart LR
  subgraph Browser["Browser (tablet / phone / laptop)"]
    SPA["React SPA<br/>core shell + lazy-loaded learning apps"]
  end
  subgraph CF["Cloudflare Worker (free tier)"]
    ASSETS["Static assets<br/>(index.html, JS chunks, i18n)"]
    API["Hono API /api/*<br/>auth · admin · apps · health"]
  end
  D1[("D1 database<br/>users, requests, sessions,<br/>login_attempts, progress")]
  SEC["Worker secret<br/>PIN_PEPPER"]

  SPA -- "GET /, /assets/*" --> ASSETS
  SPA -- "fetch /api/* (cookie sid)" --> API
  API --> D1
  SEC -. binding .-> API
```

### Components

| Component | Location | Responsibility |
|---|---|---|
| SPA shell | `src/client/` | Routing, login/request pages, landing page, settings, admin console, i18n setup, calls the API |
| Learning apps | `src/apps/<appId>/` | One self-contained game per folder: UI, game logic, translations, server-side scoring reducer |
| App registry | `src/apps/registry.ts` | The single list of installed apps, used by both client and server |
| API | `src/worker/` | Hono app: middleware (session, auth, origin check, security headers), routes, D1 repositories |
| Shared | `src/shared/` | Validators (Zod, always imported from `src/shared/zod`; ADR-0001 Amendment 1), API types, error codes, locale list, used by client and worker |
| Migrations | `migrations/` | Plain SQL D1 migrations (`NNNN_name.sql`) |
| Scripts | `scripts/` | `backlog.py` (team), `admin-code.mjs` (one-time admin setup codes, ADR-0003), `seed-local.mjs` (local test accounts) |

### Request flow: login

```mermaid
sequenceDiagram
  participant B as Browser
  participant W as Worker (Hono)
  participant D as D1
  B->>W: POST /api/auth/login {username, pin}
  W->>W: origin + content-type check, validate
  W->>D: check login_attempts (username key, client key)
  alt locked
    W-->>B: 429 {code: RATE_LIMITED, details.retryAfter} + Retry-After
  else
    W->>D: SELECT user by username
    W->>W: PBKDF2(HMAC(pepper, pin), salt) and constant-time compare
    alt mismatch or no user
      W->>D: increment login_attempts
      W-->>B: 401 {code: AUTH_INVALID}
    else ok
      W->>D: INSERT session (sha256(token)), clear attempts
      W-->>B: 200 {user} + Set-Cookie sid=token; HttpOnly; Secure; SameSite=Lax
    end
  end
```

## 2. API surface (v1)

All responses are JSON. Errors are `{ "error": { "code": "AUTH_INVALID", "details"?: … } }` and
the client translates codes to text.

Rules for every route:

- **Error codes.** Every code is listed in `API_ERROR_CODES` in `src/shared/errors.ts`. Today:
  `NOT_FOUND`, `APP_NOT_FOUND`, `VALIDATION`, `AUTH_REQUIRED`, `AUTH_INVALID`, `FORBIDDEN`,
  `RATE_LIMITED`, `CONFLICT`, `USERNAME_TAKEN`, `SETUP_INVALID`, `HTTPS_REQUIRED` and `INTERNAL`.
  Every error goes through `apiError()` in `src/worker/http/errors.ts`. To add a code, see
  [development.md](development.md#add-an-api-error-code).
  - `APP_NOT_FOUND` (404): any `/api/apps/:appId/*` path whose app id is not installed, or is a
    preview app that this environment does not offer (see
    [Preview apps](#preview-apps-preview_apps)). A known app id with an unknown sub-path is plain
    `NOT_FOUND`.
  - `USERNAME_TAKEN` (409): a user or a pending account request already has that username.
  - `SETUP_INVALID` (400): the setup code is wrong, expired or already used; a bootstrap code
    while an admin exists; or a recovery code with a learner's username. All of these get the
    same answer, so nobody can learn whether an admin or a username exists.
- **CSRF guard.** Every `/api/*` request that is not `GET`, `HEAD` or `OPTIONS` must have
  `Content-Type: application/json` and an `Origin` header exactly equal to the deployment's own
  origin. Otherwise the answer is `403 FORBIDDEN` before the route runs. A missing or `null`
  Origin is refused too (`src/worker/middleware/csrf.ts`).
- **Rate limits.** `429 RATE_LIMITED` has `details.retryAfter` (whole seconds, at least 1) and the
  same value in a `Retry-After` header. The limits (`src/worker/auth/rate-limit.ts`):

  | Key | Counts | Limit |
  |---|---|---|
  | `u:<username>` | Failed sign-ins for one username | 5 in 15 min, then locked for 15 min |
  | `d:<username>` | The same failed sign-ins, over a day | 10 in 24 h, then locked for 24 h (BUG-0038) |
  | `c:<client>` | Failed sign-ins from one client (any usernames) | 20 in 15 min, then locked for 15 min |
  | `s:<client>` | Wrong or malformed codes on `POST /api/setup` | 5 in 15 min, then locked for 15 min |
  | `r:<client>` | Accepted account requests on `POST /api/auth/requests` | 3 in 1 h, then locked for 1 h (ENH-0006) |
  | `q:<client>` | `409 USERNAME_TAKEN` answers on `POST /api/auth/requests` | 10 in 1 h, then locked for 1 h (BUG-0038) |
  | `f:<userId>` | Accepted "Tell us" reports on `POST /api/reports` | 5 in 1 h, then locked for 1 h (ENH-0057) |
  | `p:<userId>` | Rounds saved by `POST /api/apps/:appId/results` (BUG-0044 replays do not count, and are answered while locked) | 60 in 1 min, then locked for 1 min (ENH-0024) |

  `<client>` is an HMAC of IP + date, so raw IPs are never stored.
- **Plain http.** A non-GET request over `http://` on staging or production gets
  `403 HTTPS_REQUIRED` (section 6).
- **Unknown API path:** `404 NOT_FOUND`. **Unhandled error:** `500 INTERNAL`.

The user object (`MeUser` in `src/shared/auth.ts`) is
`{user: {id, username, role, language, createdAt}}`. It never contains the PIN hash.

| Method & path | Auth | Purpose |
|---|---|---|
| `GET /api/health` | none | `{status:"ok", version, db:"ok"}`. Runs `SELECT 1` on D1. Used by smoke tests. |
| `POST /api/auth/login` | none | `{username, pin}` → `200 {user: {id, username, role, language, createdAt}}` and the `sid` cookie. `400 VALIDATION` with `details.fields`; `401 AUTH_INVALID` for a wrong PIN or unknown username (same answer); `429 RATE_LIMITED` when locked (ENH-0003); `500 INTERNAL` if `PIN_PEPPER` is missing. Replaces this browser's previous session. |
| `POST /api/auth/logout` | none | Always `204`. Deletes the session if there is one and clears the `sid` cookie. |
| `GET /api/me` | user | `200 {user: {id, username, role, language, createdAt}}`, or `401 AUTH_REQUIRED` |
| `PATCH /api/me` | user | Body `{language: "en"\|"nb"}` -> `200 {user}`. Other keys are dropped; same language = no write. `400 VALIDATION {fields: ["language"]}` (also for non-JSON); `401 AUTH_REQUIRED`; `403` from the CSRF guard. ENH-0005. |
| `POST /api/setup` | none (one-time setup code) | Redeem a setup code (ADR-0003, TASK-0013, TASK-0010). Body `{code, username, pin, language?}`: `code` in any case, dashes and spaces optional; `pin` 6 to 8 digits; `language` `en` or `nb`. What the code does comes from its stored `purpose`, never from the request (rules below). `201 {user}` and the `sid` cookie (replaces this browser's previous session); `400 VALIDATION` with `details.fields`; `400 SETUP_INVALID`; `409 USERNAME_TAKEN` (only reachable with a working code); `429 RATE_LIMITED` (`s:<client>`, checked before any hashing); `403` from the CSRF guard; `500 INTERNAL` if `PIN_PEPPER` is missing. The only log line is `setup code redeemed (<purpose>, <env>)`; it never has the code, PIN, username or IP. |
| `POST /api/auth/requests` | none (CSRF, 3/client/hour) | Submit request `{username, pin, language}` -> `201` (ENH-0006) |
| `GET /api/apps` | user | `200 {apps: [{id, version, xp, level, played, lastPlayedAt}]}`: every installed learning app that this environment offers (preview apps only where `PREVIEW_APPS` lists them, section 4) with this user's XP and level (progress `data` is left out). `played` is `true` once the user has finished a round of the app, even one worth 0 XP; `lastPlayedAt` is the time of the latest saved round (ISO 8601 UTC), or `null` when never played. Both come from the user's `app_progress` row, which only a saved result writes (ENH-0026). `401 AUTH_REQUIRED` signed out. TASK-0007. The home page fetches it on every visit and shows one card per app known to both the bundle and this list (ENH-0004); a card shows "New!" while `played` is `false`. |
| `GET /api/apps/:appId/progress` | user | `200 {progress: {xp, level, data}}`. Until the first result this is the app's `initialProgress()`, and nothing is stored. Stored data from an older app `version` goes through `migrate` (without `migrate`: the initial `data`, keeping XP and level). Stored data from a **newer** version (after a rollback) gives `500 INTERNAL` and is never overwritten. `401`, `404 APP_NOT_FOUND`. TASK-0007. |
| `POST /api/apps/:appId/results` | user | Submit a finished round. A body over 16 KiB or not JSON gives `400 VALIDATION {fields: ["body"]}`. The app's `resultSchema` checks it: on failure `400 VALIDATION {fields}` (dotted paths, `body` for the root) and nothing is written. Then `applyResult` runs; the host answers `500 INTERNAL` if it returns `xpAwarded` above 1000 (`MAX_XP_PER_ROUND`) or XP/level that are not whole numbers >= 0. The progress upsert (`schema_version` = app `version`) and the **parsed** result (unknown keys such as a claimed score are dropped) are one D1 batch. `200 {progress, xpAwarded}`. `401`, `404 APP_NOT_FOUND`, `403` from the CSRF guard. TASK-0007. |
| `GET /api/admin/users` | admin | `200 {users: [{id, username, role, language, createdAt}]}`, sorted by username. Never a PIN or hash. `401 AUTH_REQUIRED` signed out, `403 FORBIDDEN` for a learner. ENH-0007. |
| `POST /api/admin/users` | admin | Body `{username, pin, role: "learner"\|"admin", language: "en"\|"nb"}`. PIN: learner 4 to 8 digits, admin 6 to 8 (with an invalid role, the admin rule is used). `201 {user}`; the username is stored lowercase and the PIN hashed with `hashPin(pin, PIN_PEPPER, pinIterations(env))`. `400 VALIDATION {fields}` (from `username`, `pin`, `role`, `language`; a non-JSON body lists all four); `409 USERNAME_TAKEN` when a user or a pending account request has the name in any case (checked before hashing and again by the insert); `401`/`403` as above; `403 FORBIDDEN` from the CSRF guard for a foreign Origin; `500 INTERNAL` if `PIN_PEPPER` is missing. The only log line is `admin created a user (<role>)`. ENH-0007. |
| `PATCH /api/admin/users/:id` | admin | Edit username / PIN / role / language *(planned, ENH-0008)* |
| `DELETE /api/admin/users/:id` | admin | Delete user (cascades sessions + progress). An admin cannot delete themselves or the last admin. *(planned, ENH-0008)* |
| `GET /api/admin/requests` | admin | List pending requests younger than 30 days (ENH-0009) |
| `POST /api/admin/requests/:id/approve` | admin | Create a learner from the request, atomically (ENH-0009) |
| `POST /api/admin/requests/:id/reject` | admin | Delete the request (ENH-0009) |

### Setup code rules (`POST /api/setup`)

Codes are made by `scripts/admin-code.mjs`: `bootstrap` by the deploy pipeline while there is no
admin, `recovery` by the manual workflow `.github/workflows/admin-access.yml` (runbook:
[Reset a forgotten PIN](runbook.md#reset-a-forgotten-pin)). Each works once, within 24 hours.

| Code purpose | Username in the body | Result |
|---|---|---|
| `bootstrap` | free, and no admin exists | Creates the first admin, deletes the code. `201`. |
| `bootstrap` | any, while an admin exists | `400 SETUP_INVALID`. A bootstrap code never resets an admin. |
| `recovery` | an existing **admin** | Replaces that admin's `pin_hash`, deletes **all** their sessions, deletes `login_attempts` `u:<username>`, deletes the code. `language` and `createdAt` are kept (the body's `language` is ignored). `201`. |
| `recovery` | free (no user, no pending account request) | Creates a **new** admin, deletes the code. Also works with zero admins. `201`. |
| `recovery` | a **learner** | `400 SETUP_INVALID`. The learner, their sessions and the code are unchanged. |
| either | a pending account request | `409 USERNAME_TAKEN` |
| either | wrong, expired or used code | `400 SETUP_INVALID` |

- Every `SETUP_INVALID` counts towards `s:<client>`. A wrong code costs no PBKDF2.
- A reset and a new admin give the same `201 {user}` shape, so the answer does not show which
  happened.
- Each redeem is one D1 batch (`src/worker/db/setupCodes.ts`). The writes are conditioned on the
  live code, and the session, lock and code deletes only act when our freshly salted `pin_hash`
  was written. Two parallel redeems of one code give exactly one `201`.

## 3. Data model (D1 / SQLite)

```mermaid
erDiagram
  users ||--o{ sessions : has
  users ||--o{ app_progress : has
  users ||--o{ app_results : has
  users {
    INTEGER id PK
    TEXT username UK "lowercase, 3-20 [a-z0-9_-]"
    TEXT pin_hash "pbkdf2-sha256$iter$salt$hash"
    TEXT role "learner | admin"
    TEXT language "en | nb"
    TEXT created_at
    TEXT updated_at
  }
  account_requests {
    INTEGER id PK
    TEXT username "unique among pending + users"
    TEXT pin_hash
    TEXT language
    TEXT created_at
  }
  sessions {
    TEXT token_hash PK "sha256(token), hex"
    INTEGER user_id FK
    TEXT created_at
    TEXT expires_at
    TEXT refreshed_at
  }
  login_attempts {
    TEXT key PK "u:<username> | c:<hmac(ip+date)> | s:<client> (setup) | r:<client> (requests)"
    INTEGER count
    TEXT window_start
    TEXT locked_until
  }
  app_progress {
    INTEGER user_id PK,FK
    TEXT app_id PK
    INTEGER schema_version
    INTEGER xp
    INTEGER level
    TEXT data "JSON, app-specific (e.g. per-skill mastery, streak)"
    TEXT updated_at
  }
  admin_setup_codes {
    TEXT code_hash PK "sha256(code), ADR-0003"
    TEXT purpose "bootstrap | recovery"
    TEXT created_at
    TEXT expires_at "24 h, single use"
  }
  app_results {
    INTEGER id PK
    INTEGER user_id FK
    TEXT app_id
    TEXT result "JSON validated by app resultSchema"
    INTEGER xp_awarded
    TEXT created_at
  }
```

Notes:

- Foreign keys use `ON DELETE CASCADE` so deleting a user removes their sessions, progress and results.
- Timestamps are ISO-8601 UTC strings.
- **No personal data:** usernames are nicknames, and there are no emails, names, birth dates or
  raw IPs. `login_attempts` client keys are HMACs that rotate daily and are purged after 24 h.
- `app_results` is kept small: a scheduled purge (cron trigger, free tier) of rows older than
  180 days *(planned)*.
- Write budget: a game round costs about 2 row writes, and a login about 2 or 3. That is far below
  100k/day.
- `app_progress.data` for `tell-time` is version 3 since ENH-0012 (version 2 since ENH-0032:
  level counters and tricky times; version 3 adds stars, streak bonus and best streak, see
  [section 4](#first-app-tell-the-time-tell-time)). It is still one JSON column, so there is
  **no D1 migration**. The host turns stored version-1 and version-2 rows into version 3 with
  the app's `migrate` when it reads them, and refuses a row from a newer version than the build
  (so a rolled-back build never overwrites version-3 data).

## 4. Learning-app module interface

Each app lives in `src/apps/<appId>/`:

```
src/apps/tell-time/
  manifest.ts        # defineApp(...): server-safe AppDefinition, imported by the registry
  icon.svg           # app icon, found by file name
  server.ts          # resultSchema + applyResult. Pure, no DOM, runs in the Worker.
  logic/             # pure game logic (question generation, clock math, wording), unit-tested
  client/App.tsx     # default export: React component implementing AppComponentProps
  client/…           # app-specific components (AnalogClock, DigitalClock, …)
  i18n/card.json     # title + description in every language, in the main bundle
  i18n/en.json       # every other text, loaded with the game (nb.json and fr.json too)
  i18n/nb.json
  i18n/fr.json
  *.test.ts
```

Contract (`src/apps/types.ts`). How the files are found differs from the first design
([ADR-0004](adr/0004-app-manifest-split.md), TASK-0007):

- `manifest.ts` exports a **server-safe** `AppDefinition`, made with `defineApp({...})`. It is
  the `AppManifest` below without `icon`, `loadClient` and `loadTexts`. The Worker imports every manifest
  through the registry, so a manifest must never import React or the game UI.
- `src/apps/client.ts` (browser bundle only) finds `client/App.tsx` and `icon.svg` **by file name**
  with `import.meta.glob`, and joins them with the definition into the full `AppManifest`. Vite
  emits each `client/App.tsx` as its own chunk, loaded the first time `/apps/<id>` opens.
- **Texts** ([ADR-0007](adr/0007-game-texts-load-with-the-game.md), ENH-0061). The manifest imports
  only `i18n/card.json` (`{en: {title, description}, nb: {...}, fr: {...}}`). `client.ts` finds
  `i18n/{en,nb,fr}.json` by file name, and `loadTexts()` fetches all languages of one game together.
  `AppHost` waits for code and texts, registers the texts as `app.<id>` (merged with the card) and
  only then renders the game. Never import the big files statically in app code: that puts them back
  in the main bundle (`src/apps/registry.test.ts` checks it). A game's tests use `createI18n` from
  `src/apps/test-i18n.ts`, which registers the full texts.
- Import `z` from `src/shared/zod`, never from `'zod'`. That module sets `jitless`, because Zod's
  default `new Function` probe is a CSP violation in the browser. `src/apps/conventions.test.ts`
  enforces the import.

Also in `types.ts`: `AppResultError` (what `submitResult` rejects with; `code` is the API error
code such as `VALIDATION`, or `NETWORK` / `UNKNOWN`), `MAX_XP_PER_ROUND` (1000) and the API
response types. Step-by-step guide: [development.md, How to add a learning app](development.md#how-to-add-a-learning-app).

```ts
import type { ComponentType } from 'react';
import type { ZodType } from '../shared/zod';

export type Locale = 'en' | 'nb';

export interface AppManifest<Result = unknown, Data = unknown> {
  id: string;                 // kebab-case, stable forever (used in DB + URLs)
  version: number;            // bump when the shape of progress `data` changes
  titleKey: string;           // key in the app's own i18n namespace "app.<id>"
  descriptionKey: string;
  icon: string;               // path to a bundled SVG
  card: AppTexts;             // i18n/card.json: title + description per language
  loadTexts: () => Promise<AppTexts>;  // the other texts, all languages at once
  loadClient: () => Promise<{ default: ComponentType<AppComponentProps<Data>> }>;
  server: AppServer<Result, Data>;
}

export interface AppServer<Result, Data> {
  resultSchema: ZodType<Result>;          // validates POST /api/apps/:id/results body
  initialProgress: () => AppProgress<Data>;
  /** Pure reducer: server-authoritative scoring. Must bound XP per round. */
  applyResult: (prev: AppProgress<Data>, result: Result, now: Date)
    => { next: AppProgress<Data>; xpAwarded: number };
  /** Optional: migrate stored data from an older manifest version. */
  migrate?: (fromVersion: number, data: unknown) => Data;
}

export interface AppProgress<Data> { xp: number; level: number; data: Data; }

export interface AppComponentProps<Data> {
  locale: Locale;
  progress: AppProgress<Data>;
  /** Posts to /api/apps/:id/results. Resolves with the updated progress and the XP awarded.
      Rejects with an AppResultError. */
  submitResult: (result: unknown) => Promise<{ progress: AppProgress<Data>; xpAwarded: number }>;
  exit: () => void;           // back to landing page
}
```

Rules for app authors:

1. Put game logic in `logic/` as pure functions and unit-test it (question generation, answer
   checking, wording).
2. All user-visible text comes from the app's i18n namespace. The parity test covers app catalogs.
3. The client sends **what happened** (e.g. questions + answers + time taken), not a score. The
   server's `applyResult` decides XP and level. It rejects or caps implausible results. The host
   also refuses more than 1000 XP per round.
4. Use the shared game components in `src/client/components/game/` (ENH-0012), so all games
   feel consistent. Import them from `src/client/components/game` (`index.ts`):
   - `LevelBadge`: the level and total XP, for example "Level 3" and "240 XP". `animate` plays a
     short pop for a level-up.
   - `StreakCounter`: "3 in a row!" with a flame, inline next to the answer feedback.
   - `StarRating`: 0 to `max` stars (default 3), one `role="img"` with the label as its
     accessible name.

   Every label is passed in already translated, from the app's own i18n namespace, so each game
   keeps its own wording. Animations respect `prefers-reduced-motion`.

   For Otto's reaction to an answer, use `GameMascot` and `useMascotReaction(right, turn)` from
   `src/client/components/mascot` (ENH-0027). The hook returns Otto's mood (`cheer` when right,
   `help` when not) and one of three lines from the `mascot` namespace (`game.right.*` or
   `game.wrong.*`). `turn`, for example the question number, picks the line. `GameMascot` shows
   a small (48 px) decorative Otto with the line as plain text. Put it inside the game's
   `role="status"` live region. See `docs/development.md`, "Using the mascot".
5. Register the app with one import and one entry in `APPS` in `src/apps/registry.ts`. Routes
   are generic (`/apps/:appId` in the SPA, `/api/apps/:appId/*` in the API). Today `APPS` holds
   one app, `tell-time` (ENH-0010).

### Preview apps (`PREVIEW_APPS`)

An app can ship as a **preview**: it is in the code and the bundle, but only some environments
offer it. Use this to let the stakeholder try a new game on staging before kids see it.

- `PREVIEW_ONLY_APP_IDS` in `src/worker/routes/apps-host.ts` lists the preview app ids. It is
  empty today: `tell-time` was a preview until the stakeholder's go and is now offered on every
  environment, production included (ENH-0010). `PREVIEW_APPS` is `""` everywhere.
- The Worker var `PREVIEW_APPS` (comma-separated app ids, set per environment in
  `wrangler.jsonc`) lists the previews this environment offers. An empty or missing value offers
  none.
- `enabledApps()` keeps every app that is not a preview, plus the previews that `PREVIEW_APPS`
  lists. `createAppsRoutes` in `src/worker/routes/apps.ts` uses it for every route.
- A preview that is off behaves as not installed: it is left out of `GET /api/apps` (so the home
  page shows no card), and every `/api/apps/<id>/*` path answers `404 APP_NOT_FOUND` (so
  `/apps/<id>` shows "We couldn't find that game."). Its JS chunk is still in the public bundle.
- Release a preview to everyone: remove its id from `PREVIEW_ONLY_APP_IDS`, or add it to the
  environment's `PREVIEW_APPS`, then deploy. See
  [runbook: Release a preview app](runbook.md#release-a-preview-app).

`apps-preview.test.ts` covers both the enabled and the disabled case with a fake preview app
(`preview-demo`), and checks that `tell-time` is offered whatever `PREVIEW_APPS` says.

### First app: "Tell the time" (`tell-time`)

Built so far (ENH-0010, ENH-0031, ENH-0013, ENH-0032, BUG-0012, ENH-0012):

- Mode: **analog → choose the time**. The clock is an SVG (`client/AnalogClock.tsx`, accessible
  name "Analog clock" with no time in it). The hour hand moves in proportion to the minutes
  (`logic/clock.ts`). Rotation uses SVG `transform` attributes, so there are no inline styles
  (CSP).
- A round is 10 questions with 4 answer buttons (time in words, each at least 56 px tall). No
  time is asked twice in a round. Wrong options are plausible mistakes: hands swapped, one hour
  off, past/to mirrored; at level 5 also the minute hand read to the nearest five (3:17 → 3:15
  or 3:20) and one minute tick off (3:17 → 3:16 or 3:18) (`logic/questions.ts`, seeded RNG).
- Levels 1 to 5 are playable: whole hours → half hours → quarters → every 5 minutes → any
  minute (`MAX_PLAYABLE_LEVEL = 5`, ENH-0031). From level 2 up, at least half of the
  questions that are not tricky times use the level's newest minutes.
- Level rules (ENH-0032), pure in `logic/levels.ts` (`nextLevelState`). Every number is an
  exported constant there: `GOOD_AT = 9`, `HARD_AT_MOST = 5`, `ROUNDS_TO_CHANGE = 2`,
  `MIN_PLAUSIBLE_MS = 300`, `RUSHED_MS = 2000`, `TRICKY_MAX = 20`, `TRICKY_PER_ROUND = 3`,
  `TRICKY_NEED = 2`, `TRICKY_NEED_RUSHED = 3`, `MIN_LEVEL = 1`, `MAX_LEVEL = 5`.
  - A round with 9 or 10 plausible right answers is **good**; two good rounds in a row move the
    kid up one level (at most 5).
  - A round with 0 to 5 is **hard**; two hard rounds in a row move the kid down one level
    (never below 1). XP is never taken away.
  - 6 to 8 right: the kid stays and both counters reset to 0. Any level change resets both.
  - **300 ms rule:** a right answer faster than 300 ms is not plausible. It never counts for
    levels, XP, stars or learning a tricky time (`countsAsRight`, `isPlausible`).
  - The result is a `LevelNote` (`up`, `oneMore`, `top`, `down`, `floor`, `stay`) that the
    client turns into the result-screen line.
- Tricky times (ENH-0032), pure in `logic/tricky.ts`. The server builds the list from the
  round's answers only (`updateTricky`); the client never sends it.
  - Round number = `rounds + 1`. A wrong answer puts the time on the list with `right: 0`,
    `due: round + 1` and `need` 2, or 3 when it took under 2 s ("rushed"); `need` never goes
    down while the time is listed.
  - A plausible right answer on a listed time adds 1 to `right` and sets `due: round + 2` (a
    one-round gap). Each time counts at most once per round. The time leaves the list when
    `right >= need`.
  - Cap 20 (`capTricky`): the entries closest to learned are dropped first, then the oldest.
    `cleanTricky` drops malformed stored entries.
  - Round building (client): `makeRound(level, rng, tricky, roundNo)` takes up to 3 due
    entries (`dueTricky`: `due <= roundNo`, minute allowed at the current level, earliest due
    first) and fills the rest from the level without repeats. These questions have
    `retry: true` and show "Let's try this one again" / "Den prøver vi igjen".
  - The second wrong answer under 2 s in a round shows a nudge once in the feedback area
    ("Take your time. Look at the short hand first.").
- Scoring (ENH-0012), pure in `logic/scoring.ts`. Every number is an exported constant there:
  `XP_PER_CORRECT = 10`, `STREAK_FROM = 3`, `STREAK_BONUS = 2`, `MAX_ROUND_XP = 150`,
  `STAR_BANDS = [5, 8, 10]`, `MAX_STARS = 3`.
  - An answer **counts** when it is right and took at least `MIN_PLAUSIBLE_MS` (300 ms,
    `countsAsRight`). A wrong answer or a right one under 300 ms earns 0 XP and ends the run;
    the rest of the round still counts.
  - `scoreRound(answers)` returns `{correct, counted, base, bonus, xp, stars, bestRun}`. `base`
    is 10 XP per counted answer. The 3rd counted answer in a row and every one after it in the
    run add `STREAK_BONUS` (2 XP). `xp = min(150, base + bonus)`. A perfect round is 100 + 16 =
    **116 XP**, so the 150 cap is only a guard.
  - Stars from `counted`: 0-4 = 0, 5-7 = 1, 8-9 = 2, 10 = 3 (`starsFor`). `correct` counts
    every right answer, fast or not, for "You got N of 10".
  - `scoreRound` never reads or returns a level. The server passes `counted` to
    `nextLevelState`, so the level rules above are unchanged.
  - The client uses `currentRun(answers)` only to show `StreakCounter` ("3 in a row!") from the
    3rd counted answer in a row. The server's numbers are the ones stored and shown on the
    result screen.
- Result screen (ENH-0012): "You got N of 10" with Otto beside it (ENH-0027), then `StarRating`
  with the server's `lastStars`, the XP line ("+92 XP, including +12 streak bonus"
  when `lastBonus` > 0, else "+80 XP"), `LevelBadge` with the level and total XP (it pops on a
  level-up), the ENH-0032 level line, and a "what's next" line. The "what's next" line is left
  out when the level note is `oneMore` or `top`, because the level line already says it ("One
  more like that and you reach level N", "You are on the top level"), so the kid reads one
  message, not two.
  - `nextGoal(level, goodRounds)` in `logic/summary.ts` is pure and reads only what the server
    stored; it never decides a level. On `MAX_LEVEL` it returns `top` ("Top level!"). Otherwise
    it returns `oneMore` when one more good round (`GOOD_AT` of 10) moves the kid up, else
    `rounds` with `ROUNDS_TO_CHANGE - goodRounds` rounds left (i18n keys `goal.*`).
  - Otto (ENH-0027) sits in `.tt-result__head` beside the title, 96 px and decorative.
    `resultMood(correct, stars)` in `App.tsx` gives `cheer` for 8 or more right
    (`ROUND_CHEER_FROM`) unless the round has 0 stars, else `help`. Under the title is one
    encouraging line: Otto's `mascot:game.roundCheer` or `game.roundHelp` (`tt-otto-line`), or
    at 0 stars ENH-0012's "Good practice! Try again?" (`tt-encourage`) instead. The kid reads
    one line, not two.
- Feedback: the right option is green with a check, a wrong pick red with a cross, and a text
  line in a `role="status"` region with `aria-live="polite"` ("Not quite. The right answer is:
  …"). Never colour alone. The region sits right under the clock, above the answer buttons
  (BUG-0012). After every answer the region also holds Otto's row (ENH-0027): a 48 px
  decorative Otto and his line from `useMascotReaction`, under the feedback line. A screen
  reader reads the line once, with the feedback.
- Wrong-answer explanation (ENH-0013). It shows only after a wrong pick, so it never gives the
  answer away.
  - `logic/explain.ts` (pure) picks the rule category for the minute and the locale, the
    minute count, and where each hand points. en: o'clock, past, quarter past, half, to,
    quarter to. nb also has "på halv" (16–29) and "over halv" (31–44).
  - `client/Explanation.tsx` renders "How to read it" / "Slik leser du klokka" inside the
    status region: one sentence per hand, then the rule, which ends with the right time in
    words (i18n keys `why.*`, plural forms `_one` / `_other`).
  - `AnalogClock` has a `highlight` prop: both hands glow and get a word on them ("hour" /
    "minutes", nb "time" / "minutter"). The clock's accessible name stays "Analog clock".
  - The Next button becomes **Got it** / **Skjønner!**. It gets focus and never moves on by
    itself.
  - Phones (BUG-0012): after a wrong pick the clock is scrolled into view, **Got it** gets focus
    with `preventScroll` and is sticky at the bottom, and short screens use a smaller
    highlighted clock, so the labelled hands and the explanation are visible together.
  - `Explanation` has a `mascot` prop, rendered in `[data-slot="mascot"]` only when set.
    Tell the time leaves it unused: Otto sits in his own row in the live region, above the
    explanation, so the explanation keeps its full width on a 320 px phone (ENH-0027).
- Server (`server.ts`): `resultSchema` = exactly 10 answers of `{h 1-12, m 0-59, chosen {h, m},
  ms 0-600000}`; unknown keys such as a claimed score are dropped. A round never repeats a
  time, so a result with the same time asked twice gives `400 VALIDATION` with `answers` in
  `fields` (ENH-0012). `applyResult` scores the answers with `scoreRound` (XP with the streak
  bonus, stars, best run). It then calls `nextLevelState` with the counted answers and
  `updateTricky`, and stores what they decided. Known limit: answers are reported by the
  client, so a crafted request can still earn up to 116 XP per round (a perfect round). The
  client is trusted only for which times it asked, so the worst case is a tricky time that is
  not re-asked, never a false level-up.
- Stored data: `TellTimeData`, `version` 3 (`TELL_TIME_DATA_VERSION`, ENH-0012). Version 1 was
  `{rounds, best, last, lastPlayedAt}`. Version 2 (ENH-0032) added the level counters, tricky
  times and the `last*` result-screen fields. Version 3 adds `lastStars`, `lastBonus` and
  `bestStreak`. `server.migrate` (via `normalizeData`) keeps every stored field that is valid
  and starts missing or broken ones at their initial value (the v3 fields at 0). It accepts
  version 1, version 2, `{}` or broken data and never throws. XP and level live in their own
  columns and are always kept. A build before ENH-0012 (v0.6.0 and older) answers `500` for a
  version-3 row; see [runbook: Roll back](runbook.md#roll-back).

  ```ts
  interface TellTimeData {
    rounds: number;              // rounds played; the next round number is rounds + 1
    best: number;                // best right answers in one round
    last: number;                // right answers in the last round
    lastPlayedAt: string | null;
    goodRounds: number;          // 0-1: good rounds in a row at this level
    hardRounds: number;          // 0-1: hard rounds in a row at this level
    tricky: { h: number; m: number; need: 2 | 3; right: number; due: number }[]; // max 20
    lastChange: 'up' | 'down' | null;                                     // last round
    lastNote: 'up' | 'oneMore' | 'top' | 'down' | 'floor' | 'stay' | null; // level line
    lastWrong: { h: number; m: number }[]; // max 10: "Let's practise these again"
    lastLearned: number;                   // tricky times learned in the last round
    lastStars: 0 | 1 | 2 | 3;              // v3: stars for the last round
    lastBonus: number;                     // v3: streak bonus XP in the last round (part of its XP)
    bestStreak: number;                    // v3: longest run of counted answers in one round, ever
  }
  ```

  The `last*` fields let the result screen show what the server decided. The list stores only
  times, counts and round numbers.
- Wording per locale (en "quarter past three", nb "kvart over tre", "halv fire", "fem på halv
  fire") lives in `logic/wording.ts`, with unit tests for all 720 minutes in both languages.

Planned (sprint 2 and later): **digital → choose the matching analog clock** (ENH-0011) and,
later, "set the clock" modes.

## 5. i18n approach

- `i18next` + `react-i18next`. Core namespaces are in `src/client/i18n/<locale>/*.json` and are
  listed in `src/client/i18n/resources.ts`. Each app namespace `app.<id>` starts with the card texts
  from its manifest; the game's other texts join it when the game is opened (section 4).
- Core namespaces:

  | Namespace | Contents | Status |
  |---|---|---|
  | `common` | App name, language label, `errors.<CODE>`, and the old greeting `hello.title` (no longer shown, see below) | built (ENH-0001) |
  | `auth` | Sign-in page, "Too many tries" message, Sign out, loading text | built (ENH-0002, ENH-0003) |
  | `setup` | Setup page (`/setup`): first admin and the "Forgot your PIN?" recovery line | built (TASK-0013, TASK-0010) |
  | `admin` | Admin console (`/admin`): home-page link, user list, "New user" form | built (ENH-0007) |
  | `apps` | The host page around a learning app (`/apps/:appId`): loading, "not found", "didn't load", back link | built (TASK-0007) |
  | `home` | Home page (`/`): subtitle, "Your games", game cards (level, XP, "New!"), "No games yet", the error and "Try again" | built (ENH-0004) |
  | `settings` | Settings page (`/settings`) and its home-page link: language picker, saved / not saved messages | built (ENH-0005) |
  | `mascot` | Otto the mascot: `name`, `label.<mood>` (accessible names for `idle`, `cheer`, `help`, `wave`), `greeting.login` and `greeting.home` ("Ahoy, {{name}}!"), and the game reactions `game.right.1`-`3`, `game.wrong.1`-`3`, `game.roundCheer` and `game.roundHelp` | built (ENH-0022, ENH-0028, ENH-0027) |

  The home page's welcome text moved from `common` to `home` (ENH-0004). Since ENH-0028 Otto
  greets the kid with `mascot:greeting.home`, so `common:hello.title` is no longer shown. It stays
  in the catalog (shared catalogs are append-only) and the i18n unit tests still use it.
  `common` also still has an unused `hello.body` key.

- Language resolution: before login, the `lang` cookie, then `navigator.language` (`nb`, `no` and
  `nn` map to `nb`), then `en`. Whenever a user becomes signed in (start-up or reload, sign-in,
  `/setup`), `users.language` wins: `SessionProvider` (`src/client/session.tsx`) switches i18next
  to it and rewrites the `lang` cookie, so the login page after sign-out stays in that language
  (ENH-0005).
- While signed in, every change through `useLanguage()` (the picker on `/settings` and the
  `LanguageSwitcher` buttons on the home, admin and game pages) switches i18next at once without a
  reload, then calls `PATCH /api/me` through `LanguageSaverContext`. Saves are queued, so the last
  choice is stored. A failed save keeps the new language and says "couldn't save"; a `401` signs
  out (ENH-0005).
- `<html lang>` follows the active language (accessibility).
- The CI parity test checks that every key exists in every locale and that no value is empty.
- The API returns error **codes** only, and the client maps them in `common.errors.*`.

## 6. Security baseline

- PIN hashing, sessions, CSRF, rate limiting and authz are described in ADR-0001.
- Plain `http://` requests are redirected to `https://` by the Worker (BUG-0002). The Worker runs
  first for **every** path (`assets.run_worker_first: true`) and serves static files through the
  `ASSETS` binding, so the redirect and headers also cover HTML and JS.
  `GET`/`HEAD` over `http://` get `301` to the same URL on `https://`; any other method gets
  `403 {"error":{"code":"HTTPS_REQUIRED"}}` (a redirect would resend a PIN that already went out
  unencrypted). Skipped when `ENVIRONMENT=local` (`src/worker/middleware/https-only.ts`).
- Security headers are set by Worker middleware on **every** response (pages, assets, API, errors,
  the http redirect). The single source of the values is
  `src/worker/middleware/security-headers.ts` (TASK-0008); keep this list in step with it:

  | Header | Value |
  |---|---|
  | `Content-Security-Policy` | `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests` |
  | `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` (no `preload`: workers.dev is a shared domain) |
  | `X-Content-Type-Options` | `nosniff` |
  | `Referrer-Policy` | `no-referrer` |
  | `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` |
  | `X-Frame-Options` | `DENY` (older browsers; modern ones use `frame-ancestors`) |
  | `Cross-Origin-Opener-Policy` | `same-origin` |
  | `Cache-Control` (only `/api/*`) | `no-store` |

  The CSP is omitted only under the Vite dev server (`npm run dev`, `import.meta.env.DEV`), whose
  HMR client injects inline scripts. Every built bundle, including the local `vite preview` used by
  CI e2e, sends the full CSP. No `'unsafe-inline'`: no inline scripts or `style=""` attributes
  (React `style={{...}}` is fine, it uses the CSSOM). The e2e fixture `cspViolations`
  (`e2e/fixtures.ts`) fails any test that triggers a CSP violation.
- No third-party scripts, fonts, analytics or trackers (a product constraint). Fonts and icons are bundled.
- All inputs are validated on the server with the shared Zod validators in `src/shared/` (ADR-0001 Amendment 1, since TASK-0007). Client validation is UX only.

## 7. Environments

| Env | Runs as | Database | URL | Deployed by |
|---|---|---|---|---|
| local | `npm run dev` (Vite + `@cloudflare/vite-plugin`, workerd) | local D1 (Miniflare, `.wrangler/state`) | `http://localhost:5173` | developer |
| staging | Worker `<app>-staging` | D1 `<app>-staging-db` | `https://<app>-staging.<subdomain>.workers.dev` | CI on every merge to `main` |
| production | Worker `<app>` | D1 `<app>-db` | `https://<app>.<subdomain>.workers.dev` | manual workflow / tag after human "go" |

- Exact names and the CI/CD pipeline are in ADR-0002 (devops).
- Migrations run in CI before deploy (`wrangler d1 migrations apply --remote --env <env>`).
  Migrations are additive and backward compatible within one deploy.
- `PIN_PEPPER` is set per environment with `wrangler secret put`. Locally it is in `.dev.vars`
  (gitignored), with an example in `.dev.vars.example`.
- `/api/health` returns `version` (git SHA injected at build) so smoke tests can confirm what
  is deployed.

```mermaid
flowchart LR
  DEV["Developer branch<br/>feat/ID-slug"] -->|PR| CI["GitHub Actions ci.yml<br/>lint · unit · build · e2e"]
  CI -->|tech-lead squash-merge| MAIN["main"]
  MAIN -->|deploy-staging.yml| STG["Worker &lt;app&gt;-staging + D1"]
  STG -->|smoke + QA verdict GO| PRODGATE{"first release:<br/>human go"}
  PRODGATE -->|deploy-production.yml| PROD["Worker &lt;app&gt; + D1"]
```

## 8. Repo layout (target)

```
.
├─ src/
│  ├─ client/                # React SPA shell
│  │  ├─ main.tsx, App.tsx   # entry; App.tsx holds the React Router route table, per session state
│  │  ├─ api.ts              # typed fetch client: sends JSON, never throws, returns error codes;
│  │  │                      #   reports every 401 AUTH_REQUIRED to onSessionEnded (BUG-0009)
│  │  ├─ router.ts           # path constants and appPath() only; routing is React Router
│  │  │                      #   (ADR-0001 Amendment 1, since TASK-0007)
│  │  ├─ session.tsx         # SessionProvider/useSession: GET /api/me, signIn, signOut; applies
│  │  │                      #   users.language and provides LanguageSaverContext (PATCH /api/me);
│  │  │                      #   a 401 AUTH_REQUIRED while signed in -> signed-out 'session-ended',
│  │  │                      #   and /login shows errors.AUTH_REQUIRED (BUG-0009)
│  │  ├─ pages/              # LoginPage.tsx, SetupPage.tsx (/setup, signed out only), HomePage.tsx (/),
│  │  │                      #   SettingsPage.tsx (/settings), AdminPage.tsx (/admin, admins only),
│  │  │                      #   AppHost.tsx (/apps/:appId)
│  │  ├─ components/         # shared UI: LanguageSwitcher, ErrorMessage, game/ (LevelBadge, StreakCounter, StarRating)
│  │  │  ├─ admin/           # AdminLink (home page), UserList, NewUserForm, admin.css
│  │  │  ├─ home/            # GameList, AppCard, apps.ts (joinApps), useAppSummaries (GET /api/apps),
│  │  │  │                   #   home.css (ENH-0004)
│  │  │  └─ language/        # LanguagePicker (/settings), SettingsLink (home page), language.css
│  │  │                      #   (ENH-0005)
│  │  └─ i18n/               # index.ts, resources.ts, {en,nb}/<namespace>.json
│  ├─ worker/                # Hono API (Worker entry: index.ts)
│  │  ├─ app.ts              # createApp(): middleware order and route mounting
│  │  ├─ routes/             # auth.ts, me.ts, health.ts, setup.ts, admin.ts, apps.ts,
│  │  │                      #   apps-host.ts (progress versions, XP guard rails)
│  │  ├─ middleware/         # csrf.ts, session.ts (sessionLoader, requireUser), https-only.ts,
│  │  │                      #   security-headers.ts, require-admin.ts (requireAdmin: 401 / 403)
│  │  ├─ auth/               # pin-hash.ts, pin.ts, session.ts, rate-limit.ts
│  │  ├─ http/               # errors.ts: apiError(), the only way to send an error
│  │  └─ db/                 # typed repositories over D1 (users.ts, sessions.ts, setupCodes.ts, progress.ts, ...)
│  ├─ apps/                  # learning apps (plug-ins)
│  │  ├─ types.ts, registry.ts   # contract; APPS, the list of installed apps (server-safe)
│  │  ├─ client.ts           # browser only: finds client/App.tsx + icon.svg by file name
│  │  ├─ check.ts            # checkApps(), used by registry.test.ts
│  │  ├─ __fixtures__/demo-counter/  # test-only app, never registered
│  │  └─ tell-time/          # first real app "Tell the time" (ENH-0010): manifest.ts, server.ts,
│  │                         #   client/ (App.tsx, AnalogClock.tsx, Explanation.tsx), logic/ (pure:
│  │                         #   clock, questions, wording, explain, levels, tricky, scoring, summary),
│  │                         #   i18n/ (en.json, nb.json)
│  └─ shared/                # zod.ts (the only Zod import), validation.ts (validateBody),
│                            #   auth.ts (login validators, MeUser), setup.ts (setup validators),
│                            #   admin.ts (create-user validator, roles, role-aware PIN rule),
│                            #   me.ts (PATCH /api/me body schema), setup-code.ts (code format,
│                            #   normalise, hash), errors.ts, i18n/locales.ts
├─ migrations/               # D1 SQL migrations
├─ e2e/                      # Playwright specs (local, CI): fixtures.ts, helpers/, *.spec.ts
│  └─ smoke/                 # read-only specs tagged @smoke, runnable with BASE_URL
├─ scripts/                  # backlog.py, admin-code.mjs, seed-local.mjs, *.test.mjs, testing/
├─ .github/
│  ├─ workflows/             # ci.yml, deploy-staging.yml, deploy-production.yml, _deploy.yml,
│  │                         #   admin-access.yml (manual: admin recovery code, TASK-0010)
│  └─ scripts/cf-deploy.mjs  # provisioning, pepper, deploy and setup-code steps for the workflows
├─ docs/                     # this file, ADRs, dev/testing/runbook/user guide
├─ team/                     # backlog, sprints, reports (agent team)
├─ wrangler.jsonc, vite.config.ts, vitest.config.ts, playwright.config.ts
└─ package.json, .nvmrc, .dev.vars.example
```

## 9. Testing levels (summary; QA owns `docs/testing.md`)

| Level | Tool | Runs | Examples |
|---|---|---|---|
| Unit | Vitest | local, CI | clock wording en/nb, question generation, `applyResult`, PIN hash format, i18n parity |
| Component | Vitest + Testing Library | local, CI | AnalogClock renders the given time, login form errors |
| API integration | Vitest + `@cloudflare/vitest-plugin` | local, CI | login + rate limit, admin authz, account request approve |
| E2E | Playwright | local, CI | login → landing → play a round; admin approves a request |
| Smoke | Playwright project `smoke` (`e2e/smoke/`, `@smoke`, `BASE_URL`) | after staging/prod deploy | `/api/health` ok, login page renders in en/nb |

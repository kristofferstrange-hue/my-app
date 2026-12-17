# Development

Owner: `devops-engineer`. Edited for clarity by `tech-writer`. Stack: [ADR-0001](adr/0001-stack.md).
Hosting and CI/CD: [ADR-0002](adr/0002-hosting.md).

## Prerequisites

- **Node 22 LTS, 22.22.0 or newer** (`engines` in `package.json`; react-router needs it). `.nvmrc`
  says `22`, so `nvm install` / `fnm install` picks the latest 22.x; on an older 22 run `nvm install`
  again. npm warns if your Node is too old.
- npm (comes with Node) and Git.
- Python 3 only for the team backlog CLI (`py -3 scripts/backlog.py` on Windows, `python3` elsewhere).
- No Docker and no Cloudflare account. Local dev runs the real Workers runtime (workerd) and a
  local D1 (SQLite) through Miniflare.

## First-time setup

```bash
git clone <repo-url> && cd <repo>
npm install
npm run dev          # http://localhost:5173
```

The first `npm run dev` does the rest for you:

1. Creates `.dev.vars` from `.dev.vars.example` if it is missing (local-only values).
2. Generates Worker types (`worker-configuration.d.ts`, gitignored).
3. Applies the local D1 migrations.

For e2e tests, install the browser once: `npm run e2e:install` (or `npx playwright install chromium`).

Behind a corporate proxy with TLS inspection, see [Troubleshooting](#troubleshooting) first.

## Run the app locally

```bash
npm run dev          # Vite + the Worker in workerd, with HMR, on http://localhost:5173
```

- The React SPA and the Hono API (`/api/*`) are served from the same origin, as in production.
- The local D1 database lives in `.wrangler/state` (gitignored).
- Port 5173 in use: `npm run dev -- --port 5174`.
- To try the production build locally: `npm run build && npm run preview` (port 4173).

## npm scripts

| Script | What it does |
|---|---|
| `dev` | Creates `.dev.vars` if missing, generates types, applies local D1 migrations, starts Vite + Worker (workerd) with HMR on port 5173 |
| `build` | Generates Worker types, typechecks (`tsc -b`), builds SPA + Worker into `dist/`. `CLOUDFLARE_ENV=staging\|production` selects the deploy environment. |
| `preview` | Serves the production build locally in workerd on port 4173 (run `build` first) |
| `lint` | ESLint + Prettier check. `npm run format` fixes formatting. With agent worktrees under `.claude/`, see [Lint](#lint). |
| `typecheck` | `wrangler types` + `tsc -b` over the app, worker and config projects |
| `test` | Vitest, all projects, then `test:scripts` (see [Tests](#tests)). `npm run test:watch` for Vitest watch mode. |
| `test:scripts` | Node's test runner on `scripts/*.test.mjs` (for example `admin-code.test.mjs`) |
| `test:e2e` | Playwright specs in `e2e/` on projects `desktop-chromium`, `mobile-chromium` (Pixel 7) and `tablet-chromium` (820x1180, touch). Starts the app itself unless `BASE_URL` is set. |
| `test:smoke` | Playwright `smoke` project: specs in `e2e/smoke/` tagged `@smoke`, against `BASE_URL` (or the local app) |
| `e2e:install` | Installs Playwright Chromium (+ OS dependencies) |
| `db:migrate:local` | Applies `migrations/*.sql` to the local D1 |
| `db:seed:local` | Creates or resets the two local test accounts (see [Database](#database-local-d1)). Local D1 only. |
| `db:migrate:staging` / `db:migrate:production` | Remote migrations. CI does this; needs Cloudflare credentials. |
| `cf-typegen` | Regenerates `worker-configuration.d.ts` (gitignored) from `wrangler.jsonc` |
| `admin:code` | `npm run admin:code -- --env local` prints a one-time admin setup code for the local D1 (TASK-0013, ADR-0003). Add `--purpose recovery` for a recovery code (TASK-0010). See [Try the setup page locally](#try-the-setup-page-locally). Staging and production codes come from GitHub Actions only (see [cf-deploy commands](#cf-deploy-commands)). |

## Environment variables and secrets

Names only, never values. `.env`, `.env.*`, `.dev.vars` and `.dev.vars.*` are gitignored, except
the `*.example` files.

**Worker (runtime) variables** live in `.dev.vars` locally (see `.dev.vars.example`) and as Worker
secrets remotely (see the [runbook](runbook.md#secrets)):

| Name | Purpose |
|---|---|
| `PIN_PEPPER` | Server-side pepper for PIN hashing (ADR-0001). Any random string locally. Changing it invalidates every stored PIN. |
| `ENVIRONMENT` | Not a secret. Set per environment in `wrangler.jsonc` (`local`, `staging`, `production`). |
| `PREVIEW_APPS` | Not a secret. Comma-separated ids of the preview learning apps this environment offers, set per environment in `wrangler.jsonc` (`vars`; the file has the current values). Empty or missing = no previews. See [How to add a learning app](#how-to-add-a-learning-app), step 8. |
| `PBKDF2_ITERATIONS` | Not a secret. PBKDF2 cost for new PIN hashes, set per environment in `wrangler.jsonc` (`vars`). An integer from 1 to 100000 (the Workers limit). A missing or invalid value logs an error and falls back to 10000 (`src/worker/auth/pin.ts`). Raising it rehashes each PIN on that user's next sign-in; see the [runbook](runbook.md#change-pbkdf2_iterations). |

**Tooling variables** (shell or CI). None are needed for the quick start. There is no
`.env.example` yet (TASK-0011); this table is the reference.

| Name | Used by | Default |
|---|---|---|
| `BASE_URL` | Playwright target URL | Unset: Playwright starts the local app |
| `E2E_PORT` | Port of the app Playwright starts | 5173 locally, 4173 in CI |
| `E2E_ENV`, `EXPECTED_VERSION`, `E2E_*_USERNAME` / `E2E_*_PIN` | Playwright harness | See [testing.md](testing.md#4-how-to-run) |
| `CI` | Playwright: use `vite preview` of the build, retries, forbid `.only` | Unset |
| `APP_VERSION` | Version baked into the build | `GITHUB_SHA` or `dev` |
| `CLOUDFLARE_ENV` | Build target environment (`staging` / `production`) | Unset: local |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | wrangler remote commands | Only in CI secrets |
| `NODE_OPTIONS=--use-system-ca` | Trust the OS certificate store (corporate TLS inspection) | Unset |

## Database (local D1)

- **Create and migrate:** `npm run dev` applies migrations automatically. To run them alone:
  `npm run db:migrate:local`.
- **New migration:** `npx wrangler d1 migrations create DB <name> --config wrangler.jsonc` creates
  `migrations/NNNN_<name>.sql`. Migrations must stay additive (see the [runbook](runbook.md#d1-migrations)).
- **Query:** `npx wrangler d1 execute DB --local --config wrangler.jsonc --command "SELECT 1"`.
- **Reset:** stop the dev server, delete `.wrangler/state`, then `npm run dev`.
- **Seed:** `npm run db:migrate:local && npm run db:seed:local` creates (or resets) two local test
  accounts: admin `admin` / PIN `123456` and learner `learner` / PIN `1234` (language `en`). The
  PINs are hashed with `PIN_PEPPER` from `.dev.vars`; if you change the pepper, run the seed again.
  The command only ever writes to the **local** D1 and refuses any argument such as `--remote`.
  Accounts on staging/production come from a one-time setup code (ADR-0003).
- **Sign in locally:** run the seed, then `npm run dev` and sign in at `http://localhost:5173/login`
  as `learner` / `1234` or `admin` / `123456`. Five wrong PINs lock a username for 15 minutes. To
  unlock at once, reset the local data or run
  `npx wrangler d1 execute DB --local --config wrangler.jsonc --command "DELETE FROM login_attempts"`.
- **Try the setup page locally:** see [below](#try-the-setup-page-locally).
- **Schema:** `migrations/0002_core_schema.sql`. Repositories: `src/worker/db/` (plain SQL, every
  function takes the `DB` binding first and an injectable `now` last).

### Try the setup page locally

`/setup` creates the first admin with a one-time code (TASK-0013, ADR-0003). It only works while
the database has **no admin**, and the seed creates one. So start from an empty local D1:

1. Stop the dev server and delete `.wrangler/state`.
2. Apply the migrations, then make a code:
   ```bash
   npm run db:migrate:local
   npm run admin:code -- --env local
   ```
   It prints a code like `ABCD-EFGH-JKMN`, valid for 24 hours, once. Only its SHA-256 hash is
   stored, and every older code is deleted.
3. Run `npm run dev`, open `http://localhost:5173/setup`, and redeem the code.

What `admin:code` says when it makes no code:

- "already has 1 admin(s). For a forgotten admin PIN use --purpose recovery.": the local D1 has
  an admin (for example after `db:seed:local`). A bootstrap code needs zero admins.
- "a setup code for local is still valid until ...": an earlier code of either purpose is still
  live. Use it, or delete `.wrangler/state` and start again.
- "table admin_setup_codes does not exist": run `npm run db:migrate:local` first.

Put the seed accounts back afterwards with `npm run db:seed:local`.

#### Try a recovery code locally

A recovery code (TASK-0010) works with or without admins, so the seed accounts can stay:

```bash
npm run db:migrate:local && npm run db:seed:local
npm run admin:code -- --env local --purpose recovery
```

It always makes a code and deletes every older unused code. On `/setup`, type the code and:

- `admin` with a new PIN of 6 to 8 digits: resets the seed admin's PIN and signs out all its
  sessions;
- a username nobody has: creates a new admin;
- `learner`: refused with "That code doesn't work. Ask for a new one.".

Run `npm run db:seed:local` again to put the seed admin's PIN back to `123456`.

## cf-deploy commands

`.github/scripts/cf-deploy.mjs` holds the Cloudflare steps of the workflows. The two used by the
manual recovery workflow `.github/workflows/admin-access.yml`:

| Command | What it does |
|---|---|
| `d1-existing --env <env>` | Like `d1`: finds the D1 database by name and writes its id into the runner's `wrangler.jsonc`. It never creates a database and fails if there is none. |
| `admin-recovery-code --env <env>` | Always makes a recovery code and replaces any older unused code. The code is masked in the log; it goes only to the job summary (heading "Admin recovery code (\<env\>)", with the `/setup` link) and the 1-day artifact `admin-setup-code` (`admin-setup-code.txt`, with a `Purpose:` line). |

Both need `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, which only CI has. Run them through
the workflow, as in the [runbook](runbook.md#reset-a-forgotten-pin).

## Translations (i18n)

The UI ships in English (`en`) and Norwegian bokmål (`nb`). English is the fallback and the source
of truth for the key set. Design: [architecture.md section 5](architecture.md#5-i18n-approach).
Contributor rules: [CONTRIBUTING.md](../CONTRIBUTING.md#add-or-change-translations).

| What | Where |
|---|---|
| Locale list, language matching, `lang` cookie | `src/shared/i18n/locales.ts` |
| i18next setup, `setLanguage`, `useLanguage` | `src/client/i18n/index.ts`. `useLanguage().setLanguage` switches the UI and the `lang` cookie, then saves through `LanguageSaverContext`. `SessionProvider` (`src/client/session.tsx`) provides the saver, which calls `PATCH /api/me` while signed in (ENH-0005). |
| Stored language after sign-in | `src/client/session.tsx`: `users.language` wins over the cookie and the browser |
| Core catalogs | `src/client/i18n/<locale>/<namespace>.json` |
| Bundled core namespaces | `src/client/i18n/resources.ts` |
| Learning-app catalogs (namespace `app.<appId>`) | `src/apps/<appId>/i18n/<locale>.json` |
| API error codes | `src/shared/errors.ts`; text in `common.errors.<CODE>` |

### Add a key

1. Add the key to `src/client/i18n/en/<namespace>.json`.
2. Add the same key to `src/client/i18n/nb/<namespace>.json`, with a real Norwegian text.
3. Use it with `t('<group>.<key>')`. Keys are typed, so a typo fails `npm run typecheck`.
4. Run `npm test`.

### Add a core namespace

The core namespaces today are `common`, `auth`, `setup`, `admin`, `apps`, `home`, `settings`
and `mascot` (see [architecture.md section 5](architecture.md#5-i18n-approach)).

1. Create `src/client/i18n/en/<ns>.json` and `src/client/i18n/nb/<ns>.json`.
2. In `src/client/i18n/resources.ts`, import both files and add them to `coreResources` under `en`
   and `nb`.
3. Use it with `useTranslation('<ns>')` or `t('<ns>:<key>')`.
4. Run `npm test`.

### Add an API error code

1. Add the code to `API_ERROR_CODES` in `src/shared/errors.ts`.
2. Add `errors.<CODE>` to both `en/common.json` and `nb/common.json`.
3. Run `npm test`.

### Learning-app catalogs

Put them in `src/apps/<appId>/i18n/en.json` and `nb.json`, and pass them in the manifest's `i18n`
field. `registerAppNamespaces` (`src/client/i18n/apps.ts`) registers them as `app.<appId>`. Do not
list them in `resources.ts`. For typed keys, augment `ResourceNamespaceMap` as shown in
`src/client/i18n/i18next.d.ts`. The full steps are in
[How to add a learning app](#how-to-add-a-learning-app).

### The parity test

`src/client/i18n/catalogs.test.ts` is release-blocking: CI fails if it fails. It reads the
catalog files from disk, so a new file is covered as soon as it exists. It checks that:

- every key exists in both `en` and `nb`;
- no value is empty and every value is a string;
- the `{{placeholders}}` are the same in both languages;
- every core namespace file on disk is bundled in `resources.ts`, and nothing else is;
- every error code (API codes plus the client-only `NETWORK` and `UNKNOWN`) has
  `common.errors.<CODE>` text in both languages.

Run it alone:

```bash
npx vitest run src/client/i18n/catalogs.test.ts
```

Each failure names the namespace, key and locale, for example
`common: "hello.title" is missing in nb`.

## Tests

Test levels, conventions and how to run each suite: [testing.md](testing.md). Where test files go:

| Files | Runner / project | Runtime |
|---|---|---|
| `src/worker/**/*.test.ts` | Vitest `worker` | workerd via `@cloudflare/vitest-plugin`; real local D1 with `migrations/` applied (setup: `src/worker/test/apply-migrations.ts`). Use `import { env, exports } from 'cloudflare:workers'`. |
| `src/**/*.test.tsx` | Vitest `dom` | jsdom (React components) |
| other `src/**/*.test.ts` | Vitest `unit` | Node (pure logic) |
| `e2e/**/*.spec.ts` | Playwright `desktop-chromium`, `mobile-chromium`, `tablet-chromium` | Chromium, local app or `BASE_URL` |
| `e2e/smoke/**/*.spec.ts` | Playwright `smoke` (tests tagged `@smoke`) | Any `BASE_URL`; read-only, no seeded data |
| `scripts/*.test.mjs` | `npm run test:scripts` (Node `--test`, with `--experimental-strip-types`) | Node. `scripts/testing/fake-d1.mjs` stands in for wrangler, on `node:sqlite` with the real migrations. |

`npm test` runs Vitest and then `npm run test:scripts`. Anything after `npm test --` goes to the
script tests, not to Vitest. To filter Vitest, call it directly:

```bash
npx vitest run setup            # files whose path contains "setup"
npx vitest run --project worker # one Vitest project
```

Smoke against staging:
`BASE_URL=https://skillquest-staging.<account-subdomain>.workers.dev npm run test:smoke`.

### Lint

`npm run lint` runs `eslint .` and `prettier --check .`. Until TASK-0021 is done, ESLint also
lints agent worktrees under `.claude/worktrees/` and reports errors there. In a checkout that has
worktrees, run:

```bash
npx eslint . --ignore-pattern ".claude/**"
npx prettier --check .
```

Prettier already ignores `.claude/`. CI has no worktrees, so `npm run lint` is fine there.

### Local e2e and the seed accounts

- Without `BASE_URL`, the Playwright `webServer` runs `npm run db:migrate:local && npm run
  db:seed:local` and then starts the app (`npm run dev`, or `vite preview` when `CI` is set).
- Local e2e signs in as the seed accounts `learner` / `1234` and `admin` / `123456`. No `E2E_*`
  variables are needed on a local target (`credentials()` in `e2e/helpers/env.ts`).
- Locally Playwright reuses a dev server that is already running on the port, and then the seed
  does **not** run. Run `npm run db:seed:local` yourself first, or use a free port:
  `E2E_PORT=5183 npm run test:e2e`.
- On local targets only, the fixture in `e2e/fixtures.ts` sends a random `CF-Connecting-IP` for
  each test. Without it, all tests would share one client and hit the 20-failure client lock
  (ENH-0003). On Cloudflare the edge sets this header, so a client-supplied value has no effect.
- CI creates `.dev.vars` (`node scripts/ensure-dev-vars.mjs`) **before** `npm run build`. The
  build copies `.dev.vars` into `dist/`, and `vite preview` reads it from there. Without it the
  preview Worker has no `PIN_PEPPER` and every sign-in returns `500 INTERNAL`.

## Validation and routing

Both triggers in [ADR-0001 Amendment 1](adr/0001-stack.md) were reached in TASK-0007, so Zod and
React Router are in use.

### Validation (Zod)

- Validators live in `src/shared/` (for example `auth.ts`, `setup.ts`, `admin.ts`). The API runs
  them as the real check; the client runs the same ones for quick feedback.
- Import `z` from `src/shared/zod`, never from `'zod'`. That module turns on `jitless` mode,
  because Zod's default `new Function` probe breaks the CSP in the built app.
  `src/apps/conventions.test.ts` fails if a file imports `'zod'` directly.
- For a request body, use `validateBody(schema, FIELDS, body)` from `src/shared/validation.ts`. It
  returns `{ ok: true, value }` or `{ ok: false, fields }`, and the route sends `fields` as
  `400 VALIDATION {details: {fields}}`.
- A dev server sends no CSP, so a CSP problem only shows on a build. Run e2e on the build at
  least once: `npm run build`, then `CI=1 npm run test:e2e` (Playwright then uses `vite preview`).
  `.dev.vars` must exist before the build; see [Local e2e](#local-e2e-and-the-seed-accounts).

### Routing (React Router)

- `src/client/App.tsx` holds the route table (`BrowserRouter`, `<Routes>`), with one set of
  routes for signed out and one for signed in.
- `src/client/router.ts` holds only the path constants (`HOME_PATH`, `LOGIN_PATH`, `SETUP_PATH`,
  `ADMIN_PATH`, `SETTINGS_PATH`, `APP_PATH`) and `appPath(id)`.
- Navigate with `<Link to={...}>`, `<Navigate to={...} replace />` or `useNavigate()` from
  `'react-router'`. Pass only these constants or `appPath()` of a registered app, never a value
  from the URL or the API, so navigation cannot become an open redirect.
- A component test that renders a page on its own needs a `<MemoryRouter>` around it.

## How to add a learning app

A learning app is one folder plus one line in the registry. The contract and the reasons behind it
are in [architecture.md section 4](architecture.md#4-learning-app-module-interface). Copy the shape
of the test-only fixture in `src/apps/__fixtures__/demo-counter/`. (The fixture has no `icon.svg`,
because it is never registered.)

1. Create `src/apps/<id>/`. The id is kebab-case, 2 to 40 characters, starts with a letter, and
   never changes: it is stored in the database and used in URLs (`/apps/<id>`, `/api/apps/<id>/*`).
2. `server.ts`: the `AppServer`. Pure code with no React and no DOM, because it runs in the Worker.
   - `resultSchema`: a Zod schema for what the game sends after a round. Send what happened
     (questions, answers, time taken), never a score. Bound every array and number.
     Import `z` from `src/shared/zod`, never from `'zod'` (a test checks this, and it keeps the CSP
     clean).
   - `initialProgress()`: progress for a kid who has never played (`{ xp: 0, level: 1, data }`).
   - `applyResult(prev, result, now)`: returns `{ next, xpAwarded }`. The server decides XP and
     level here. Use whole numbers >= 0, and at most 1000 `xpAwarded` per round. The host answers
     `500 INTERNAL` and stores nothing if the reducer breaks these rules.
   - `migrate(fromVersion, data)` (optional): upgrades stored `data` after you bump `version`.
     Without it, older stored `data` is replaced by the initial `data`; XP and level are kept.
3. `manifest.ts`:
   ```ts
   export const myApp = defineApp({ id, version: 1, titleKey, descriptionKey, i18n: { en, nb }, server });
   ```
   This file is server-safe: it must not import the client.
4. `client/App.tsx`:
   ```tsx
   export default function App({ locale, progress, submitResult, exit }: AppComponentProps<Data>) { ... }
   ```
   `submitResult(result)` resolves with `{ progress, xpAwarded }` or rejects with an
   `AppResultError` (`code`, for example `VALIDATION`). `exit()` goes back to the home page. The
   host loads this file as its own chunk the first time `/apps/<id>` is opened.
5. `icon.svg`: the app icon. `i18n/en.json` and `i18n/nb.json`: namespace `app.<id>`. Both must
   contain the `titleKey` and `descriptionKey` keys. The parity test covers these files.
   The home page shows each app as a card: `icon.svg` at 72 px square, the title, the description
   and the kid's level and XP (ENH-0004). Draw the icon square, and keep the description to one
   short sentence in both languages.
6. Put game logic in `logic/` as pure, unit-tested functions.
7. Register it in `src/apps/registry.ts`: `import { myApp } from './<id>/manifest';` and add
   `myApp` to `APPS`. `npm test` (`src/apps/registry.test.ts`) checks the id format, unique ids,
   `version`, the i18n keys, `client/App.tsx`, `icon.svg` and `initialProgress()`.
8. Optional: ship it to staging only (a preview). Use this when the stakeholder should try the
   game before kids see it on production.
   - Add the id to `PREVIEW_ONLY_APP_IDS` in `src/worker/routes/apps-host.ts`.
   - Add the id to `PREVIEW_APPS` in `wrangler.jsonc` at the top level (local) and in
     `env.staging.vars`. Leave it out of `env.production.vars`. The value is comma-separated,
     for example `"my-app,other-app"`.
   - Run `npm run cf-typegen` so the generated `Env` type knows the new value (`npm run dev`,
     `build` and `typecheck` also run it).
   - Where the id is not listed, the app has no home card and its API answers
     `404 APP_NOT_FOUND` ([architecture.md](architecture.md#preview-apps-preview_apps)). To
     release it later, see [runbook: Release a preview app](runbook.md#release-a-preview-app).

Nothing else changes: the API routes, the `/apps/:appId` page, progress storage and i18n
registration are generic.

Test it:

- Server part: `createApp({ apps: [myApp] })`, as in `src/worker/routes/apps.test.ts`.
- Client part: `<AppHost apps={[manifest]} />` inside a `<MemoryRouter>`, as in
  `src/client/pages/AppHost.test.tsx`. Build `manifest` with `toManifest()` from
  `src/apps/client.ts`.

## Using the mascot

Otto the otter is the SkillQuest mascot (ENH-0022). He is an inline SVG, so he needs no network
requests and no CSP changes. The code is in `src/client/components/mascot/`.

### Import it

Always import from the folder's `index.ts`:

```tsx
// in src/client/
import { Mascot, MascotGreeting } from '../components/mascot';
// in a learning app, src/apps/<id>/client/
import { Mascot } from '../../../client/components/mascot';
```

### Props

```tsx
<Mascot mood="wave" size="m" />                  // decorative, next to a text line
<Mascot mood={right ? 'cheer' : 'help'} label /> // announced as "Otto cheering"
```

| Prop | Values | Default |
|---|---|---|
| `mood` | `idle`, `cheer`, `help`, `wave`, or the aliases `happy` and `think` | `idle` |
| `size` | `s` (48 px), `m` (96 px), `l` (160 px), or a number of CSS px | `m` |
| `label` | none (decorative), `true` (translated name for the mood) or a translated string | none |
| `animate` | `true` or `false` (a still picture) | `true` |
| `className` | extra CSS class on the `<svg>` | none |

### Pick a mood

| Mood | Use it for | Alias |
|---|---|---|
| `idle` | Otto just being there, no event | |
| `cheer` | Success: a right answer, a good round, a level up | `happy` |
| `help` | Mistakes and errors: a wrong answer, a wrong PIN, a failed request | `think` |
| `wave` | Greetings: the sign-in page, the home page | |

The aliases match the concept files `otto-happy.svg` and `otto-think.svg`. `data-mood` on the
`<svg>` always shows the resolved mood (`cheer`, not `happy`).

### Size

Otto is always square with the same `viewBox`, so a mood change never moves the layout. Use a
named size. If you need a number, keep it between 48 and 160 px.

### Decorative or labelled

- Leave out `label` when the text next to Otto already says everything. He gets
  `aria-hidden="true"` and screen readers skip him. This is the usual case.
- Pass `label` when Otto alone carries meaning. He gets `role="img"` and a name from the
  `mascot` namespace (`label.<mood>`, for example "Otto waving" / "Otto vinker").
- Pass a string to use your own name. Translate it first.

### Motion

Otto plays one short, gentle animation (at most 600 ms, no flashing) when he appears and on
every mood change. `prefers-reduced-motion: reduce` turns it off, also when the setting changes
while the page is open; a CSS rule in `mascot.css` is the safety net. `animate={false}` gives a
still picture. Reduced motion always wins over `animate`.

### MascotGreeting

`MascotGreeting` is Otto (size `m`, decorative) with a speech-bubble line next to him (ENH-0028).
The sign-in and home pages use it.

```tsx
<MascotGreeting mood="wave">{t('mascot:greeting.login')}</MascotGreeting>
```

- `mood`: default `wave`.
- `children`: the line. It is normal text, so screen readers read it.
- `lineClassName`: an extra class for the line, for example `mascot-greeting__line--big` (the
  home page).

The line sits beside Otto when there is room and moves below him with large text, so nothing
overlaps at 375 px with 200% text.

### GameMascot

`GameMascot` is Otto reacting to an answer in a game (ENH-0027). Tell the time uses it.
`useMascotReaction(right, turn)` gives his mood and line:

- Right: mood `cheer` and one of `mascot:game.right.1`-`3` ("Great job!").
- Wrong: mood `help` and one of `mascot:game.wrong.1`-`3` ("Almost! Let's look together.").
- `turn` (for example the question number) picks the line, so it varies from question to
  question.

```tsx
import { GameMascot, useMascotReaction } from '../../../client/components/mascot';

const otto = useMascotReaction(right, questionIndex);

<div role="status" aria-live="polite">
  <p>{feedbackText}</p>
  {picked ? <GameMascot mood={otto.mood}>{otto.line}</GameMascot> : null}
</div>;
```

- Put it inside the game's live region. The picture is decorative (`aria-hidden`) and the line
  is plain text, so a screen reader reads it once, with the feedback.
- `size`: default `s` (48 px), so the answer buttons and Next stay on screen on a phone.
- `className`: an extra class on the row.

The line always sits beside Otto and wraps there, also with large text. A mood change
plays Otto's short animation, never with reduced motion.

## Config files

| File | Purpose |
|---|---|
| `wrangler.jsonc` | Worker, assets, D1 bindings. Top level = local, plus `env.staging` and `env.production`. |
| `vite.config.ts` | React + Cloudflare Vite plugins, `__APP_VERSION__` |
| `vitest.config.ts` | Vitest projects `unit`, `dom`, `worker` |
| `playwright.config.ts` | `testDir: 'e2e'`, `BASE_URL`, projects `desktop-chromium`, `mobile-chromium`, `tablet-chromium`, `smoke` |
| `tsconfig.{app,worker,node}.json` | Client (DOM), Worker (workers runtime types), Node tooling and `e2e/` |
| `eslint.config.js`, `.prettierrc.json` | Lint and format |
| `migrations/` | D1 SQL migrations `NNNN_name.sql` |

## Troubleshooting

- **`SELF_SIGNED_CERT_IN_CHAIN` during `npm install` or the Playwright download** (corporate TLS
  inspection): make Node trust the OS certificate store, for example
  `NODE_OPTIONS=--use-system-ca npm install` (Node >= 22.15). Do not disable TLS verification.
- **npm 11 warns about install scripts:** `esbuild` and `workerd` need their postinstall (native
  binaries). They are approved in `package.json` under `allowScripts`.
- **Port 5173 in use:** `npm run dev -- --port 5174`.
- **Reset local data:** stop the dev server, delete `.wrangler/state`, then `npm run dev`.
- **Types for `env.DB` missing in the editor:** `npm run cf-typegen`.
- **Windows: `backlog.py` prints `?` instead of `→`:** expected on a non-UTF-8 console. The tool no
  longer crashes (BUG-0001). Set `PYTHONIOENCODING=utf-8` if you want the arrow.

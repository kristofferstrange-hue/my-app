# Contributing

This repo is built by an agent team working in sprints. The rules below apply to every agent
and every human contributor. The source is
[`team/WORKING_AGREEMENT.md`](team/WORKING_AGREEMENT.md). If the two differ, the working
agreement wins. It changes only through a retro.

## Workflow

Every change starts as a backlog item (`BUG-`, `ENH-` or `TASK-`).

```
new → ready → in-progress → in-review → in-test → done   (or wontfix)
```

1. The tech-lead refines an item to `ready`: acceptance criteria, effort, dependencies.
2. Set it to `in-progress` and create a branch from `main`.
3. Commit with tests. Open a PR and set the item to `in-review`.
4. The tech-lead reviews and **squash-merges** to `main`. Only the tech-lead merges.
5. CI deploys `main` to staging. The item goes to `in-test`.
6. QA verifies on staging. Pass → `done`. Fail → back to `in-progress` with a note.

`main` must always be deployable.

### Branches

| Kind | Branch |
|---|---|
| Feature or enhancement | `feat/<ID>-slug` |
| Bug fix | `fix/<ID>-slug` |
| Tooling, docs, config | `chore/<ID>-slug` |

Example: `fix/BUG-0001-windows-console-crash`.

### Commit messages

```
<ID>: <imperative summary>
```

Example: `ENH-0002: Add username and PIN login form`.

### Definition of Done

An item is `done` only when:

- the acceptance criteria are met and QA verified them on staging;
- new logic has unit tests, user-visible flows have an e2e test, and CI is green;
- the tech-lead reviewed and merged it to `main`;
- docs are updated (user guide, dev docs, `CHANGELOG.md`) when behaviour or setup changed;
- no new S1 or S2 bugs were introduced;
- the status is `done` and the handoff is logged in the sprint log.

### Hard rules

- Never commit secrets. Local secrets live in `.env` and `.dev.vars` (both gitignored).
- Production deploys, anything that costs money, creates accounts or changes DNS need the human's
  explicit "go".
- Found a problem outside your task? File it. Do not fix it silently.

## Use the backlog CLI

Never create backlog files or IDs by hand. Use `scripts/backlog.py` (Python 3, no dependencies).

### Windows setup

`python3` is usually not on PATH on Windows. Use `py -3` instead:

```bash
py -3 scripts/backlog.py list --status open
```

On a non-UTF-8 console the tool prints `?` instead of the `→` arrow. That is harmless. Set
`PYTHONIOENCODING=utf-8` (PowerShell: `$env:PYTHONIOENCODING = "utf-8"`) if you want the arrow.

On macOS and Linux, use `python3 scripts/backlog.py ...`. The examples below use `python3`.

### File an item

```bash
# Bug: severity S1 (site down, data loss, security) … S4 (cosmetic)
python3 scripts/backlog.py new bug "Login button does nothing on Safari" --severity S2 --component web --by qa-engineer

# Enhancement: value 1–5, effort S/M/L
python3 scripts/backlog.py new enh "Remember last search" --value 3 --effort S --by qa-engineer

# Task
python3 scripts/backlog.py new task "Set up Playwright" --effort M --by tech-lead
```

Useful options: `--env local|staging|production`, `--regression`, and `--body-file steps.md` for
a description or repro steps. A good bug has steps, expected result, actual result and the
environment.

### Find and update items

```bash
python3 scripts/backlog.py list --status open          # or: ready, in-progress, all
python3 scripts/backlog.py list --type bug --sprint 0
python3 scripts/backlog.py show BUG-0001
python3 scripts/backlog.py set BUG-0001 status=in-progress assignee=developer sprint=1
python3 scripts/backlog.py note BUG-0001 "Root cause: missing await in auth.ts"
python3 scripts/backlog.py board
```

## Add a new learning app

Learning apps ("games") are plug-ins. The contract is in
[architecture.md, section 4: Learning-app module interface](docs/architecture.md#4-learning-app-module-interface).
Read it first. In short:

1. Create the folder `src/apps/<appId>/`. The `appId` is kebab-case and never changes, because it
   is stored in the database and used in URLs.
2. Add `manifest.ts` (id, version, title and description keys, icon, i18n catalogs, lazy
   `loadClient`).
3. Add `server.ts` with a Zod `resultSchema` and a pure `applyResult` reducer. The server decides
   XP and level. The client only reports what happened.
4. Put game logic in `logic/` as pure functions, with unit tests.
5. Add translations in `i18n/en.json` and `i18n/nb.json`.
6. Register the app with **one line** in `src/apps/registry.ts`.

You do not change core routes, tables or the landing page. Bump `version` in the manifest when the
shape of the stored progress `data` changes, and add `migrate` if old data must be converted.

> The registry and types are built in TASK-0007. Until then, the folder layout above is the plan.

## Add or change translations

The UI supports English (`en`) and Norwegian bokmål (`nb`). English is the fallback.
Step-by-step instructions: [docs/development.md, Translations](docs/development.md#translations-i18n).

| Text | File |
|---|---|
| Core UI (today only `common`; `auth` and `admin` are planned) | `src/client/i18n/<locale>/<namespace>.json` |
| A learning app (namespace `app.<appId>`) | `src/apps/<appId>/i18n/<locale>.json` |
| API error messages | `common.errors.<CODE>` in the core catalogs. The API sends only codes (`src/shared/errors.ts`). |

Rules:

- Add every new key to **both** `en` and `nb` in the same commit. The parity test
  (`src/client/i18n/catalogs.test.ts`) fails CI if a key is missing in one locale, a value is
  empty, or the `{{placeholders}}` differ.
- A new core namespace needs two JSON files **and** an entry in `src/client/i18n/resources.ts`.
  The parity test fails if a file on disk is not bundled there.
- A new API error code in `src/shared/errors.ts` needs `common.errors.<CODE>` text in both
  locales.
- Never hard-code user-visible text, including in games. Use `t()` with interpolation.
- Time wording ("halv fire", "kvart over tre") is part of the Tell the time lesson. It lives in
  the app's `logic/wording.ts` with unit tests, not in generic `Intl` formatting.
- Adding a new language needs a tech-lead decision. The locale list is in
  `src/shared/i18n/locales.ts`.

**User docs:** `docs/user-guide.md` is the English master. When you change it, update
`docs/user-guide.nb.md` too (once it exists), keeping the same headings and button names as the
UI.

## Local development and tests

- Setup, npm scripts and env vars: [docs/development.md](docs/development.md).
- Test levels and how to run them: [docs/testing.md](docs/testing.md).

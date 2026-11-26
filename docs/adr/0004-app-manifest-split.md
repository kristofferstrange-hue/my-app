# ADR-0004: Learning-app manifest is server-safe; client and icon found by file name

- **Status:** accepted
- **Date:** 2026-11-26
- **Decider:** tech-lead

## Context

Architecture section 4 (ADR-0001) described one `AppManifest` per app in `manifest.ts`, with
`icon` and `loadClient: () => import('./client/App')`. The Worker imports the registry to serve
`/api/apps/*`. If `manifest.ts` holds `loadClient`, the Worker bundle pulls in React and the game
UI, and the worker typecheck (no DOM, no JSX) fails. TASK-0007 found this while it built the
plug-in contract.

## Options considered
| Option | Pros | Cons |
|---|---|---|
| Keep §4 as written (`loadClient` in `manifest.ts`) | One file describes the whole app | Game UI in the Worker bundle; worker typecheck breaks; bigger Worker cold start |
| Two registries (server and client), each listing every app | Explicit | Two lists to keep in sync; easy to forget one |
| `manifest.ts` exports a server-safe `AppDefinition`; the client finds `client/App.tsx` and `icon.svg` by file name (`import.meta.glob` in `src/apps/client.ts`) | One registry line per app; Worker stays free of UI; Vite still makes one lazy chunk per app | A naming convention instead of an import; a wrong file name is only caught by a test |

## Decision

Option 3. `manifest.ts` exports `defineApp({ id, version, titleKey, descriptionKey, i18n, server })`
(`AppDefinition` = `AppManifest` without `icon` and `loadClient`). `src/apps/client.ts` joins each
registered definition with `./<id>/client/App.tsx` (lazy) and `./<id>/icon.svg` into the full
`AppManifest`, in the browser bundle only. `src/apps/registry.test.ts` fails when a registered app
has no `client/App.tsx` or `icon.svg`, so the convention is enforced in CI.

## Consequences

- Adding an app is still one folder plus one line in `src/apps/registry.ts`.
- `manifest.ts` and `server.ts` must never import React or anything from `client/`.
- Zod is imported only through `src/shared/zod.ts`, which sets `jitless` so Zod never probes
  `new Function` (blocked by our CSP and by workerd).

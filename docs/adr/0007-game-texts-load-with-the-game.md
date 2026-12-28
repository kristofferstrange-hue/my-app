# ADR-0007: Game texts load with the game

- **Status:** accepted (built in ENH-0061)
- **Date:** 2026-12-28
- **Decider:** tech-lead

## Context
Every game's texts, in all three languages, are in the main bundle through `manifest.ts`. They are about 15 KB gzip of the
143.67 KB index chunk at v0.14.0, and each new game adds more to every page, also for kids who never open it. Home, My rewards
and admin need only each game's name and description.

## Options considered
| Option | Pros | Cons |
|---|---|---|
| Keep everything in the main bundle | Nothing to change, never a missing text | Grows with every game |
| One lazy file per game **and language** | Smallest download | Switching language in a round needs the network: raw keys, flashes and an offline error case. Saves about 2 KB per game over the next option |
| One lazy chunk per game with **all languages**, plus a small eager card file | One load, together with the game's code; language switch stays instant and works offline | A game's first load is about 2 KB bigger than needed |

## Decision
- `src/apps/<id>/i18n/card.json` holds `title` and `description` in every offered language and is in the main bundle.
- `src/apps/<id>/i18n/{en,nb,fr}.json` holds the rest. All three load as one chunk with the game, before its first render.
- `manifest.ts` has the card texts only, so the Worker does not bundle game texts either.
- The same JSON file is never imported both eagerly and lazily (the bundler would move it back to the main chunk).
- Order in sprint 08: ENH-0061 merges before ENH-0019 and ENH-0062, so new texts are written once in the final form.

## Consequences
- A new game costs the first page its card texts and icon only.
- The parity tests read the files by path, since the manifest no longer carries them.
- Core texts (`report`, `admin`, ...) are still in the main bundle. They can follow the same pattern later.
- No effect on stored data or on rollback.

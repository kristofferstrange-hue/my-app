# ADR-0006: World trip: our own country names, capitals and flags

- **Status:** accepted
- **Date:** 2026-12-08
- **Decider:** tech-lead

## Context
World trip (ENH-0045) needs country names, capitals and flags in en/nb/fr. Rules: no external
fetches or CDNs, strict CSP, small bundle, and the server checks answers. Emoji flags show as
two letters on Windows. Capitals have no browser API at all.

## Options considered
| Option | Pros | Cons |
|---|---|---|
| Names from `Intl.DisplayNames` at runtime | No strings to write | Output differs by browser/ICU version (flaky tests, nb gaps on some builds); capitals still need our own strings; the server cannot render the same text |
| Our own names in the app's i18n JSON | Same text everywhere; parity test covers it; checkers can review it | ~270 short strings to write and check |
| Emoji flags | Zero bytes | Not rendered on Windows |
| Flag image files (PNG/SVG per country) | Exact | 45+ files, larger bundle, sourcing/licence work |
| Flags drawn from a small data table (layout + colours) + simplified hand-made emblems | Tiny (target <= 15 KB gzip for Europe), our own, CSP-safe | Emblems are simplified; ~18 need hand work |

## Decision
- Country and capital names are our own strings in `src/apps/world-trip/i18n/*.json`. A unit
  test compares the country names with `Intl.DisplayNames` in Node and fails on any difference
  that is not on a reviewed allowlist: a free second opinion, never used at runtime.
- Flags (ENH-0050) are drawn from data by one renderer; emblems are simplified own drawings.
- Europe = the 44 states of the UN M49 "Europe" region plus Cyprus. No disputed territories
  until a later slice decides it explicitly.
- Answers travel as ISO 3166-1 alpha-2 codes; the server checks codes, never names.

## Consequences
- Translation quality is ours: French and Norwegian names go through the native-speaker checks
  (TASK-0046, and the next Norwegian check like TASK-0038).
- The world slice (ENH-0051) multiplies the string and flag work by about 4; split per continent.

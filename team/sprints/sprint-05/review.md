# Sprint 05 — review

- **Goal met:** yes — Back to menu in every game (human request), Fraction bakery, Flags of Europe, Pattern hunt detective level, World trip name fixes, CI cost savings.
- **Extra (unplanned, approved):** public-repo audit + admin-code guard (TASK-0058, TASK-0060), sign-in hardening (BUG-0038). Repo made public 2026-12-15.
- **Production:** https://skillquest.eikeli.workers.dev — v0.12.0 (6f29b22, 2026-12-15, no migrations, smoke 11/11)
- **Test report:** `team/test-reports/2026-12-09-sprint-05-rc.md` — GO (addendum: CI green after going public)

## Done
ENH-0053, ENH-0044, ENH-0050, ENH-0047, BUG-0037, BUG-0029, TASK-0053, BUG-0038, TASK-0058, TASK-0060.

## Not done
Stretch ENH-0048, ENH-0020, ENH-0023 — not started.

## Quality
Open bugs S1/S2/S3/S4: 0/0/1/12 (S3: BUG-0041). New: BUG-0039..0041, ENH-0054, TASK-0056, TASK-0057, TASK-0059, TASK-0061.

## Notes
- GitHub Actions billing stop blocked CI for ~6 days; merges proceeded on full local evidence; resolved by going public.
- CI e2e is at 18–19 of its 20-minute timeout (TASK-0061) — first item next sprint.

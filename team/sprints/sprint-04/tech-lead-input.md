# Sprint 04 — tech-lead input (refinement 2026-12-07)

Base: main e73d4d3. All items below are `ready` with Given/When/Then in their log notes (`backlog.py show <ID>`).
Every new string needs en, nb and fr (parity test).

## Recommended scope

Committed: 19 points (capacity 20, last velocity 19). Stakeholder priority first.

| # | ID | Title (short) | Eff | Pts | Why |
|---|---|---|---|---|---|
| 1 | ENH-0006 | Kid asks for an account (/request, rate-limited) | M | 3 | Stakeholder decision 2026-12-07 |
| 2 | ENH-0009 | Admin approves / rejects requests | M | 3 | Same, must ship with ENH-0006 |
| 3 | ENH-0040 | Otto outfits on the reward track | L | 5 | Fun for kids (re-estimated M → L) |
| 4 | ENH-0043 | Kind "reward XP full" message | S | 1 | Fun / kind wording |
| 5 | ENH-0037 | "Too fast to count" line on results | S | 1 | Kind wording |
| 6 | ENH-0039 | Math within 100 / 1000 (levels 9-11) | M | 3 | Challenge for older kids |
| 7 | BUG-0019 | Word breaks on My rewards (320 px / 200%) | S | 1 | Readability for young readers |
| 8 | BUG-0021 | Word breaks in sound switches + home | S | 1 | Same fix, same branch |
| 9 | TASK-0050 | Fix flaky layout.spec:156 | S | 1 | Keeps CI trustworthy |

Stretch, in order: ENH-0023 (give-to-child card, after ENH-0009, same files) 1 pt; ENH-0024 (result-flood limit) 1 pt.
Carry-over, not pointed: TASK-0046 (French wording check, waits for the stakeholder's contact).

## ENH-0024: still needed?
Yes, but low value (3 → 2). The daily reward cap only limits reward XP. It does not limit
writes: each result still writes 3 rows, and game XP is uncapped. A looping client could use up
the free D1 write budget for the day. With one family this is unlikely, so it stays stretch.

## Migrations
- **0006** `0006_user_rewards_equipped.sql` (ENH-0040): `ALTER TABLE user_rewards ADD COLUMN equipped TEXT`.
  It only adds a column, with no table rebuild (the ADR-0005 trap does not apply). It is rollback-safe.
- No migration for ENH-0006/0009: `account_requests` exists since 0002 and has had fr since 0005. The DB layer is in
  `src/worker/db/accountRequests.ts`.
- Others: none (ENH-0037 / ENH-0039 change only the JSON data or the level table).

## Suggested batches and file ownership
- **Batch 1, in parallel:**
  - A: ENH-0006 → ENH-0009 (+ENH-0023). Owns routes auth/admin, LoginPage, AdminPage, new RequestPage, i18n auth/admin.
  - C: ENH-0043 + ENH-0037. Owns db/rewards.ts, shared/rewards.ts, RewardNotice, the result screen and i18n rewards.json.
  - D: BUG-0019/0021 + TASK-0050. Owns rewards.css, sound.css, home.css, language.css and e2e/layout.spec.ts.
  - E: ENH-0039. Owns src/apps/math only.
- **Batch 2:** B, ENH-0040, after C and D are merged. It touches the same rewards files and CSS. Owns migration 0006, Otto.tsx, RewardsPage and routes/me.

## Risks
1. **Production is still v0.7.0.** v0.10.0 (migrations 0004 + 0005, 0005 is a table rebuild) is not tagged yet.
   The human should tag v0.10.0 at 234e284 before any sprint-04 release. Otherwise 0004, 0005 and 0006 all ship in one go.
2. **ENH-0006 adds the first public write endpoint.** The safeguards are 3 requests per client per hour, 20 pending at most,
   30-day expiry, the hashed PIN and no sign-in before approval. "Nickname taken" shows which nicknames exist,
   which is fine for one family.
3. **No notifications.** The parent only sees requests when opening /admin (badge with count). There is no email, by design (no personal data).
4. ENH-0040 SVG art is the biggest unknown (L). If it runs late, ship 3 items instead of 5, the same day, rather than slip the sprint.
5. CSS fixes (D) touch shared pages. Run language.spec + layout.spec on all 3 projects with CI fonts (retro sprint 03 rule).

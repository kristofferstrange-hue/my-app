# ADR-0005: Rebuilding a parent table in D1 without cascade data loss

- **Status:** accepted
- **Date:** 2026-12-07
- **Decider:** tech-lead

## Context
SQLite cannot change a CHECK constraint (or most column definitions) in place; the table must be
rebuilt. D1 enforces foreign keys and `PRAGMA foreign_keys` cannot be switched off inside a
migration (only `defer_foreign_keys`). `DROP TABLE parent` runs an implicit `DELETE`, which fires
`ON DELETE CASCADE` on every child table, even with deferred foreign keys. The textbook
"create new, copy, drop old, rename" rebuild of `users` would therefore empty `sessions`,
`app_progress`, `app_results` and `user_rewards`. First hit by ENH-0036 (migration 0005,
language `fr`; first written as 0003, renumbered to run after ENH-0035's `0004_user_rewards`,
which added a fourth child).

## Options considered
| Option | Pros | Cons |
|---|---|---|
| Naive rebuild (create new, copy, drop, rename) | Short, textbook | Silently deletes every child row in D1 |
| No CHECK, validate language only in the app (zod) | No rebuild ever again | Loses a database-level guard; still needs one rebuild to remove the CHECK |
| Back up parent + children, drop children first, rebuild parent, recreate children, copy back | No row is lost; one migration, one transaction | Long file; every child DDL is repeated and must match the previous schema exactly |

## Decision
Use option 3 for any migration that rebuilds a table other tables reference:
1. copy the parent and every (transitive) child into plain `_mNNNN_*` backup tables;
2. drop the children (deepest first), then the parent;
3. recreate the parent, then the children with identical FKs and indexes;
4. copy back parents first, with explicit column lists, keeping primary keys;
5. drop the backups.
Every such migration ships a migration test (pattern: `src/worker/db/migration-0005.test.ts`) that
seeds rows in **every** table on a separate `MIGRATION_TEST_DB`, applies the migration and
compares full contents, table/index lists, `foreign_key_list` and `foreign_key_check`. The
test also asserts that its table list equals the database's tables and that its list of
children equals every table whose `foreign_key_list` points at the parent, so a child table
added later (as `user_rewards` was) makes the test fail until the rebuild handles it. The
reviewer sabotages the migration with the naive rebuild once to see the test fail. Before
production, devops notes a D1 Time Travel restore point (automatic, 30 days). There is no
staging row-count rehearsal via CI: no workflow reads staging/production D1 with secrets
(stakeholder-delegated decision, 2026-12-07, ENH-0036); the migration tests are the proof.

## Consequences
- Rebuild migrations are long but safe; a new child table must be added to the next rebuild.
- Prefer schema designs that avoid future rebuilds (e.g. new values not guarded by CHECK lists
  that are expected to grow), but keep CHECKs where they protect data.

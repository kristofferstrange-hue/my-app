-- Migration number: 0001 	 init
-- Walking skeleton (TASK-0002): proves the D1 migrations pipeline (local, Vitest, CI, staging,
-- production) without creating any tables. The real schema (users, sessions, progress, ...)
-- arrives in TASK-0005 as a new migration. Migrations are additive; never edit an applied one.
SELECT 1;

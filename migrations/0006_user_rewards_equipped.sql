-- Migration number: 0006 	 user_rewards_equipped
-- ENH-0040: the Otto outfit a kid has chosen. Additive only: one nullable column, no table
-- rebuild (so the ADR-0005 cascade trap does not apply) and every existing row keeps its values.
--
-- - equipped: an outfit id from src/shared/rewards.ts (kind 'outfit'), or NULL = no outfit
--   (Otto looks as before). Written only by PATCH /api/me/rewards, which checks on the server
--   that the outfit is unlocked by reward_xp.
-- - Rollback-safe: older builds never read or write this column.

ALTER TABLE user_rewards ADD COLUMN equipped TEXT;

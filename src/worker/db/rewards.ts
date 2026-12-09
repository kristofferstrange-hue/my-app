import {
  DAILY_REWARD_XP_CAP,
  canEquip,
  capReachedNow,
  findReward,
  EMPTY_REWARD_STATE,
  newlyUnlocked,
  type RewardState,
  type RoundReward,
} from '../../shared/rewards';

/**
 * Reward track storage (ENH-0035, `user_rewards`). The rules live in `src/shared/rewards.ts`;
 * the upsert below is the same rule as `addRewardXp`, done in SQL so it is atomic inside the
 * round's D1 batch (two rounds saved at once cannot both use the same daily allowance).
 */
interface RewardRow {
  reward_xp: number;
  day: string;
  day_xp: number;
}

function stateFromRow(row: RewardRow | undefined | null): RewardState {
  return row ? { rewardXp: row.reward_xp, day: row.day, dayXp: row.day_xp } : EMPTY_REWARD_STATE;
}

export async function getRewardState(db: D1Database, userId: number): Promise<RewardState> {
  const row = await db
    .prepare('SELECT reward_xp, day, day_xp FROM user_rewards WHERE user_id = ?')
    .bind(userId)
    .first<RewardRow>();
  return stateFromRow(row);
}

/** Reward XP added by the upsert: the round's XP, up to what is left of the day's cap. */
const ADD = 'MAX(0, MIN(?2, ?5 - CASE WHEN day = ?3 THEN day_xp ELSE 0 END))';

/**
 * Two statements to append to the round's batch: read the row as it was, then add `xpAwarded`
 * (the server's value, never the client's) up to the daily cap. Pass the batch results of both
 * to `roundRewardFrom`. In an UPDATE every right-hand side sees the old row, so `day` and
 * `day_xp` in ADD are the stored values.
 */
export function rewardStatements(
  db: D1Database,
  input: { userId: number; xpAwarded: number; day: string; ts: string },
): [D1PreparedStatement, D1PreparedStatement] {
  return [
    db
      .prepare('SELECT reward_xp, day, day_xp FROM user_rewards WHERE user_id = ?1')
      .bind(input.userId),
    db
      .prepare(
        `INSERT INTO user_rewards (user_id, reward_xp, day, day_xp, updated_at)
         VALUES (?1, MAX(0, MIN(?2, ?5)), ?3, MAX(0, MIN(?2, ?5)), ?4)
         ON CONFLICT (user_id) DO UPDATE SET
           reward_xp = reward_xp + ${ADD},
           day_xp = CASE WHEN day = ?3 THEN day_xp ELSE 0 END + ${ADD},
           day = ?3,
           updated_at = ?4
         RETURNING reward_xp, day, day_xp`,
      )
      .bind(
        input.userId,
        Math.max(0, Math.floor(input.xpAwarded)),
        input.day,
        input.ts,
        DAILY_REWARD_XP_CAP,
      ),
  ];
}

/** What the round did to the track, from the batch results of `rewardStatements`. */
export function roundRewardFrom(
  before: D1Result | undefined,
  after: D1Result | undefined,
): { state: RewardState; reward: RoundReward } {
  const prev = stateFromRow(before?.results[0] as RewardRow | undefined);
  const row = after?.results[0] as RewardRow | undefined;
  if (!row) throw new Error('reward upsert returned no row');
  const next = stateFromRow(row);
  const xpAdded = next.rewardXp - prev.rewardXp;
  return {
    state: next,
    reward: {
      xpAdded,
      capped: next.dayXp >= DAILY_REWARD_XP_CAP,
      capReachedNow: capReachedNow(xpAdded, next.dayXp),
      unlocked: newlyUnlocked(prev.rewardXp, next.rewardXp),
    },
  };
}

// ---- Otto outfits (ENH-0040, migration 0006 `user_rewards.equipped`) ----

interface EquippedRow {
  reward_xp: number;
  equipped: string | null;
}

/**
 * The outfit Otto wears, from a stored row. A stored id that is not an unlocked outfit on the
 * current track reads as null (defensive: only `setEquipped` writes the column).
 */
export function equippedFrom(row: EquippedRow | null | undefined): string | null {
  if (!row || row.equipped === null) return null;
  return canEquip(row.reward_xp, row.equipped) ? row.equipped : null;
}

/** The outfit Otto wears for this kid, or null (also without a `user_rewards` row). */
export async function getEquipped(db: D1Database, userId: number): Promise<string | null> {
  const row = await db
    .prepare('SELECT reward_xp, equipped FROM user_rewards WHERE user_id = ?')
    .bind(userId)
    .first<EquippedRow>();
  return equippedFrom(row);
}

/**
 * Stores the kid's outfit choice. Returns false, and changes nothing, when `outfit` is not an
 * unlocked outfit: the reward XP check is part of the UPDATE, so it is atomic, and a kid
 * without a `user_rewards` row has nothing unlocked. `null` (no outfit) always succeeds; without
 * a row there is nothing to clear.
 */
export async function setEquipped(
  db: D1Database,
  userId: number,
  outfit: string | null,
  ts: string,
): Promise<boolean> {
  if (outfit === null) {
    await db
      .prepare('UPDATE user_rewards SET equipped = NULL, updated_at = ?2 WHERE user_id = ?1')
      .bind(userId, ts)
      .run();
    return true;
  }
  const reward = findReward(outfit);
  if (!reward || reward.kind !== 'outfit') return false;
  const row = await db
    .prepare(
      `UPDATE user_rewards SET equipped = ?2, updated_at = ?4
       WHERE user_id = ?1 AND reward_xp >= ?3
       RETURNING equipped`,
    )
    .bind(userId, outfit, reward.threshold, ts)
    .first<{ equipped: string }>();
  return row !== null;
}

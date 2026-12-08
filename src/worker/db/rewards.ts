import {
  DAILY_REWARD_XP_CAP,
  capReachedNow,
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

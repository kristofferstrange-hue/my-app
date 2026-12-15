import {
  DAILY_GOAL_ROUNDS,
  EMPTY_DAILY_GOAL_STATE,
  previousDay,
  viewFor,
  type DailyGoalState,
  type RoundDailyGoal,
} from '../../shared/daily-goal';

/**
 * Daily goal storage (ENH-0020, `user_daily_goal`, migration 0007). The rules live in
 * `src/shared/daily-goal.ts`; the upsert below is the same rule as `applyCountedRound`, done in
 * SQL so it is atomic inside the round's D1 batch (two rounds saved at once both count).
 */
interface DailyGoalRow {
  day: string;
  rounds: number;
  streak: number;
  last_met_day: string;
}

export function dailyGoalStateFromRow(row: DailyGoalRow | null | undefined): DailyGoalState {
  return row
    ? { day: row.day, rounds: row.rounds, streak: row.streak, lastMetDay: row.last_met_day }
    : EMPTY_DAILY_GOAL_STATE;
}

export async function getDailyGoalState(db: D1Database, userId: number): Promise<DailyGoalState> {
  const row = await db
    .prepare('SELECT day, rounds, streak, last_met_day FROM user_daily_goal WHERE user_id = ?')
    .bind(userId)
    .first<DailyGoalRow>();
  return dailyGoalStateFromRow(row);
}

/** Today's rounds after this one, from the stored row (UPDATE right-hand sides see the old row). */
const ROUNDS = '(CASE WHEN day = ?2 THEN rounds ELSE 0 END + 1)';
/** This round reaches the goal, and the goal was not already met today. */
const JUST_MET = `(${ROUNDS} = ?4 AND last_met_day != ?2)`;

/**
 * One statement to append to the round's batch, only for rounds with `xpAwarded > 0`. Adds the
 * round to today's count and, on the round that reaches the goal, extends or restarts the
 * streak. Pass its batch result to `roundDailyGoalFrom`.
 */
export function dailyGoalStatement(
  db: D1Database,
  input: { userId: number; today: string; ts: string; goal?: number },
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO user_daily_goal (user_id, day, rounds, streak, last_met_day, updated_at)
       VALUES (?1, ?2, 1, CASE WHEN ?4 = 1 THEN 1 ELSE 0 END, CASE WHEN ?4 = 1 THEN ?2 ELSE '' END, ?5)
       ON CONFLICT (user_id) DO UPDATE SET
         rounds = ${ROUNDS},
         streak = CASE WHEN ${JUST_MET}
                    THEN CASE WHEN last_met_day = ?3 THEN streak + 1 ELSE 1 END
                    ELSE streak END,
         last_met_day = CASE WHEN ${JUST_MET} THEN ?2 ELSE last_met_day END,
         day = ?2,
         updated_at = ?5
       RETURNING day, rounds, streak, last_met_day`,
    )
    .bind(
      input.userId,
      input.today,
      previousDay(input.today),
      input.goal ?? DAILY_GOAL_ROUNDS,
      input.ts,
    );
}

/**
 * What the round did to the goal, from the upsert's batch result. Rounds only go up by one, so
 * "today's count equals the goal and the goal was met today" is true on exactly one round a day.
 */
export function roundDailyGoalFrom(
  result: D1Result | undefined,
  today: string,
  goal: number = DAILY_GOAL_ROUNDS,
): { state: DailyGoalState; dailyGoal: RoundDailyGoal } {
  const row = result?.results[0] as DailyGoalRow | undefined;
  if (!row) throw new Error('daily goal upsert returned no row');
  const state = dailyGoalStateFromRow(row);
  return {
    state,
    dailyGoal: {
      view: viewFor(state, today, goal),
      justMet: state.day === today && state.rounds === goal && state.lastMetDay === today,
    },
  };
}

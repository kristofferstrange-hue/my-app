/**
 * Daily goal and "days in a row" (ENH-0020). Pure, shared by the Worker and the SPA.
 *
 * One goal across all games: DAILY_GOAL_ROUNDS rounds per Europe/Oslo day (`rewardDay(now)`,
 * the same day the reward cap counts in). A round counts when the server saved it with
 * `xpAwarded > 0`. The streak goes up on each day the goal is met and quietly starts again after
 * a day without it: `viewFor` simply reports 0 (and the UI shows nothing) once it has lapsed.
 *
 * The Worker is the only writer (`src/worker/db/daily-goal.ts`, in the round's D1 batch); its SQL
 * mirrors `applyCountedRound` below, and a unit test proves they agree.
 */

export const DAILY_GOAL_ROUNDS = 3;

/** What is stored per kid (`user_daily_goal`). '' days mean "never". */
export interface DailyGoalState {
  /** Oslo day `rounds` counts for. */
  day: string;
  /** Counted rounds on `day` (may go past the goal). */
  rounds: number;
  /** Days in a row with the goal met, ending on `lastMetDay`. */
  streak: number;
  /** Last Oslo day the goal was met. */
  lastMetDay: string;
}

export const EMPTY_DAILY_GOAL_STATE: DailyGoalState = {
  day: '',
  rounds: 0,
  streak: 0,
  lastMetDay: '',
};

/** What the home card and the host notice show. */
export interface DailyGoalView {
  goal: number;
  /** Counted rounds today, at most `goal` (a 4th round still shows 3 of 3). */
  today: number;
  metToday: boolean;
  /** Current run of days, or 0 when it has lapsed (shown only when >= 2). */
  daysInRow: number;
}

/** `GET /api/me/daily-goal` */
export interface DailyGoalResponse {
  dailyGoal: DailyGoalView;
}

/** Added to `POST /api/apps/:appId/results` answers for rounds that counted. */
export interface RoundDailyGoal {
  view: DailyGoalView;
  /** This round is the one that reached today's goal (true once per day). */
  justMet: boolean;
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * The calendar day before `day` ('YYYY-MM-DD'), by date arithmetic on the string only (no time
 * zone: the day is already an Oslo day). Returns '' for anything that is not such a string.
 */
export function previousDay(day: string): string {
  const m = DAY.exec(day);
  if (!m) return '';
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** Counted rounds already on `today` (0 when the stored day is another day). */
function roundsOn(state: DailyGoalState, today: string): number {
  return state.day === today ? state.rounds : 0;
}

/**
 * Adds one counted round on `today`. The round that brings today's count to the goal also
 * extends the streak (by 1 when the goal was met yesterday, else it starts at 1).
 */
export function applyCountedRound(
  state: DailyGoalState,
  today: string,
  goal: number = DAILY_GOAL_ROUNDS,
): { next: DailyGoalState; justMet: boolean } {
  const rounds = roundsOn(state, today) + 1;
  const justMet = rounds === goal && state.lastMetDay !== today;
  const next: DailyGoalState = justMet
    ? {
        day: today,
        rounds,
        streak: state.lastMetDay === previousDay(today) ? state.streak + 1 : 1,
        lastMetDay: today,
      }
    : { ...state, day: today, rounds };
  return { next, justMet };
}

export function viewFor(
  state: DailyGoalState,
  today: string,
  goal: number = DAILY_GOAL_ROUNDS,
): DailyGoalView {
  const live =
    state.lastMetDay !== '' &&
    (state.lastMetDay === today || state.lastMetDay === previousDay(today));
  return {
    goal,
    today: Math.min(roundsOn(state, today), goal),
    metToday: state.lastMetDay === today,
    daysInRow: live ? state.streak : 0,
  };
}

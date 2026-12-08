/**
 * Reward track (ENH-0035). Pure, shared by the Worker and the SPA.
 *
 * Kids climb one track with "reward XP". Every XP a game awards (the server's `xpAwarded`) also
 * counts as reward XP, at most DAILY_REWARD_XP_CAP per Europe/Oslo day. Reward XP only goes up;
 * a reward unlocks when reward XP reaches its threshold and stays unlocked. Nothing is spent,
 * bought or traded. Game XP and levels are never changed by this.
 *
 * The Worker is the only writer (`src/worker/db/rewards.ts`, same D1 batch as the saved round);
 * its SQL mirrors `addRewardXp` below. ENH-0040 adds Otto outfits as more catalogue entries.
 */

export const DAILY_REWARD_XP_CAP = 400;
/** Kids who already had game XP when the track shipped start with their total, at most this. */
export const WELCOME_REWARD_XP_MAX = 1000;
export const REWARD_TIME_ZONE = 'Europe/Oslo';

export type RewardKind = 'sticker' | 'medal';

export interface RewardDefinition {
  /** Stable forever (sent by the API, used for the picture). */
  id: string;
  /** Reward XP needed. Strictly increasing along the track. */
  threshold: number;
  kind: RewardKind;
  /** Key in the `rewards` i18n namespace: `items.<id>`. */
  nameKey: `items.${string}`;
}

const reward = (id: string, threshold: number, kind: RewardKind): RewardDefinition => ({
  id,
  threshold,
  kind,
  nameKey: `items.${id}`,
});

/** The track, in order. */
export const REWARDS: readonly RewardDefinition[] = [
  reward('anchor', 250, 'sticker'),
  reward('shell', 600, 'sticker'),
  reward('lighthouse', 1000, 'sticker'),
  reward('bronze-medal', 1500, 'medal'),
  reward('compass', 2200, 'sticker'),
  reward('ships-wheel', 3000, 'sticker'),
  reward('silver-medal', 4000, 'medal'),
  reward('sailboat', 5200, 'sticker'),
  reward('treasure-chest', 6600, 'sticker'),
  reward('gold-medal', 8000, 'medal'),
];

/** `YYYY-MM-DD` of `now` in Europe/Oslo: the day the cap counts in. */
export function rewardDay(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: REWARD_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** What is stored per kid (`user_rewards`). `day` is '' before the first counted round. */
export interface RewardState {
  rewardXp: number;
  day: string;
  dayXp: number;
}

export const EMPTY_REWARD_STATE: RewardState = { rewardXp: 0, day: '', dayXp: 0 };

/** Reward XP already counted on `day` (0 when the stored day is another day). */
export function todayXp(state: RewardState, day: string): number {
  return state.day === day ? state.dayXp : 0;
}

/**
 * Adds a round's XP to the track, up to the daily cap. A new day starts counting from 0.
 * Negative or fractional input is treated as 0 / rounded down (the host already refuses those).
 */
export function addRewardXp(
  state: RewardState,
  xpAwarded: number,
  day: string,
): { next: RewardState; xpAdded: number; capped: boolean; capReachedNow: boolean } {
  const used = todayXp(state, day);
  const xp = Math.max(0, Math.floor(xpAwarded));
  const xpAdded = Math.max(0, Math.min(xp, DAILY_REWARD_XP_CAP - used));
  const dayXp = used + xpAdded;
  return {
    next: { rewardXp: state.rewardXp + xpAdded, day, dayXp },
    xpAdded,
    capped: dayXp >= DAILY_REWARD_XP_CAP,
    capReachedNow: capReachedNow(xpAdded, dayXp),
  };
}

/**
 * ENH-0043: whether this round is the one that filled today's cap: it added reward XP and the
 * day's total is now at the cap. False for rounds after that (they add 0) and below the cap.
 */
export function capReachedNow(xpAdded: number, dayXpAfter: number): boolean {
  return xpAdded > 0 && dayXpAfter >= DAILY_REWARD_XP_CAP;
}

/** Ids of rewards unlocked at `rewardXp`. */
export function unlockedIds(rewardXp: number): string[] {
  return REWARDS.filter((r) => rewardXp >= r.threshold).map((r) => r.id);
}

/** Ids whose threshold lies in (before, after]: what a round just unlocked. */
export function newlyUnlocked(before: number, after: number): string[] {
  return REWARDS.filter((r) => before < r.threshold && after >= r.threshold).map((r) => r.id);
}

/** The next locked reward, or null when the whole track is unlocked. */
export function nextReward(rewardXp: number): RewardDefinition | null {
  return REWARDS.find((r) => rewardXp < r.threshold) ?? null;
}

export function findReward(id: string): RewardDefinition | undefined {
  return REWARDS.find((r) => r.id === id);
}

/** Backfill rule for kids who already had game XP: their total, at most WELCOME_REWARD_XP_MAX. */
export function welcomeRewardXp(totalGameXp: number): number {
  return Math.max(0, Math.min(Math.floor(totalGameXp), WELCOME_REWARD_XP_MAX));
}

// ---- API shapes ----

/** Added to `POST /api/apps/:appId/results` responses. */
export interface RoundReward {
  xpAdded: number;
  /** Today's cap is reached (after this round). */
  capped: boolean;
  /** This round moved today's reward XP up to the cap (ENH-0043). Implies `capped`. */
  capReachedNow: boolean;
  /** Reward ids this round unlocked, in track order. */
  unlocked: string[];
}

/** `GET /api/me/rewards` */
export interface MyRewardsResponse {
  rewards: {
    rewardXp: number;
    todayXp: number;
    dailyCap: number;
    unlocked: string[];
  };
}

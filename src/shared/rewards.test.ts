import { describe, expect, it } from 'vitest';
import {
  DAILY_REWARD_XP_CAP,
  EMPTY_REWARD_STATE,
  REWARDS,
  addRewardXp,
  capReachedNow,
  newlyUnlocked,
  nextReward,
  rewardDay,
  unlockedIds,
  welcomeRewardXp,
} from './rewards';

// ENH-0035: the reward track rules.

describe('catalogue', () => {
  it('has the 15 agreed thresholds (10 + 5 Otto outfits), strictly increasing, unique ids', () => {
    expect(REWARDS.map((r) => r.threshold)).toEqual([
      250, 600, 800, 1000, 1500, 1800, 2200, 3000, 3500, 4000, 4600, 5200, 6600, 7300, 8000,
    ]);
    expect(new Set(REWARDS.map((r) => r.id)).size).toBe(REWARDS.length);
    expect(REWARDS.every((r) => r.nameKey === `items.${r.id}`)).toBe(true);
  });

  it('needs at least 20 capped days for the whole track', () => {
    const last = REWARDS.at(-1)!.threshold;
    expect(Math.ceil(last / DAILY_REWARD_XP_CAP)).toBeGreaterThanOrEqual(20);
  });
});

describe('rewardDay (Europe/Oslo)', () => {
  it('uses the Oslo date, not the UTC date', () => {
    // 23:30 UTC on 7 Dec is 00:30 on 8 Dec in Oslo (UTC+1 in winter).
    expect(rewardDay(new Date('2026-12-07T22:59:59.000Z'))).toBe('2026-12-07');
    expect(rewardDay(new Date('2026-12-07T23:00:00.000Z'))).toBe('2026-12-08');
    // Summer time (UTC+2).
    expect(rewardDay(new Date('2026-07-01T21:59:00.000Z'))).toBe('2026-07-01');
    expect(rewardDay(new Date('2026-07-01T22:00:00.000Z'))).toBe('2026-07-02');
  });
});

describe('addRewardXp (daily cap)', () => {
  const D1 = '2026-12-07';
  const D2 = '2026-12-08';

  it('adds the round XP while under the cap', () => {
    const r = addRewardXp(EMPTY_REWARD_STATE, 116, D1);
    expect(r).toEqual({
      next: { rewardXp: 116, day: D1, dayXp: 116 },
      xpAdded: 116,
      capped: false,
      capReachedNow: false,
    });
  });

  it('adds only what is left of the cap, then nothing more that day', () => {
    let state = { rewardXp: 900, day: D1, dayXp: 348 };
    const partial = addRewardXp(state, 116, D1);
    expect(partial.xpAdded).toBe(52);
    expect(partial.capped).toBe(true);
    expect(partial.capReachedNow).toBe(true);
    expect(partial.next).toEqual({ rewardXp: 952, day: D1, dayXp: 400 });
    state = partial.next;
    const none = addRewardXp(state, 116, D1);
    expect(none.xpAdded).toBe(0);
    expect(none.capped).toBe(true);
    expect(none.capReachedNow).toBe(false);
    expect(none.next.rewardXp).toBe(952);
  });

  it('starts counting again on the next day', () => {
    const full = { rewardXp: 800, day: D1, dayXp: 400 };
    const r = addRewardXp(full, 116, D2);
    expect(r).toEqual({
      next: { rewardXp: 916, day: D2, dayXp: 116 },
      xpAdded: 116,
      capped: false,
      capReachedNow: false,
    });
  });

  it('ENH-0043 capReachedNow: below, reaching, already full, 0 XP', () => {
    expect(capReachedNow(100, 300)).toBe(false); // below the cap
    expect(capReachedNow(52, DAILY_REWARD_XP_CAP)).toBe(true); // this round filled it
    expect(capReachedNow(0, DAILY_REWARD_XP_CAP)).toBe(false); // already full before
    expect(capReachedNow(0, 0)).toBe(false); // 0 XP round
    expect(addRewardXp({ rewardXp: 0, day: D1, dayXp: 400 }, 0, D1).capReachedNow).toBe(false);
    expect(addRewardXp({ rewardXp: 0, day: D1, dayXp: 300 }, 100, D1).capReachedNow).toBe(true);
  });

  it('never adds more than the cap from one huge round', () => {
    expect(addRewardXp(EMPTY_REWARD_STATE, 1000, D1).xpAdded).toBe(DAILY_REWARD_XP_CAP);
  });

  it('treats negative XP as 0', () => {
    expect(addRewardXp(EMPTY_REWARD_STATE, -5, D1).xpAdded).toBe(0);
  });
});

describe('unlock rules', () => {
  it('unlocks at exactly the threshold and keeps earlier ones', () => {
    expect(unlockedIds(249)).toEqual([]);
    expect(unlockedIds(250)).toEqual(['anchor']);
    expect(unlockedIds(1000)).toEqual(['anchor', 'shell', 'scarf', 'lighthouse']);
    expect(unlockedIds(8000)).toHaveLength(15);
  });

  it('reports only thresholds crossed by this round', () => {
    expect(newlyUnlocked(200, 300)).toEqual(['anchor']);
    expect(newlyUnlocked(250, 300)).toEqual([]);
    expect(newlyUnlocked(0, 1000)).toEqual(['anchor', 'shell', 'scarf', 'lighthouse']);
    expect(newlyUnlocked(500, 500)).toEqual([]);
  });

  it('nextReward is the first locked one, or null at the end', () => {
    expect(nextReward(0)?.id).toBe('anchor');
    expect(nextReward(250)?.id).toBe('shell');
    expect(nextReward(8000)).toBeNull();
  });
});

describe('welcomeRewardXp (backfill)', () => {
  it('is the total game XP, at most 1000', () => {
    expect(welcomeRewardXp(0)).toBe(0);
    expect(welcomeRewardXp(430)).toBe(430);
    expect(welcomeRewardXp(1000)).toBe(1000);
    expect(welcomeRewardXp(5400)).toBe(1000);
  });
});

import { Hono } from 'hono';
import type { MeResponse } from '../../shared/auth';
import { viewFor, type DailyGoalResponse } from '../../shared/daily-goal';
import { validateUpdateMe } from '../../shared/me';
import {
  DAILY_REWARD_XP_CAP,
  rewardDay,
  todayXp,
  unlockedIds,
  validateEquip,
  type EquipResponse,
  type MyRewardsResponse,
} from '../../shared/rewards';
import { getDailyGoalState } from '../db/daily-goal';
import { getEquipped, getRewardState, setEquipped } from '../db/rewards';
import { toPublicUser, updateUserLanguage } from '../db/users';
import { apiError } from '../http/errors';
import { requireUser } from '../middleware/session';
import type { AppEnv } from '../types';

/**
 * The signed-in user's own account, mounted at `/api/me`. Signed out: `401 AUTH_REQUIRED`.
 *
 * - `GET /` (ENH-0002) -> `200 {user, equipped}`. `equipped` is the chosen Otto outfit or null
 *   (ENH-0040), so Otto wears it on first paint.
 * - `PATCH /` (ENH-0005) `{language: 'en' | 'nb' | 'fr'}` -> `200 {user}` with the
 *   stored language. `400 VALIDATION {fields: ['language']}` for a missing or unsupported
 *   language or a body that is not JSON. Other keys are ignored: a user can never change their
 *   own role, username or PIN here. The CSRF guard (JSON + same Origin) runs before this router.
 * - `GET /rewards` (ENH-0035) -> `200 {rewards: {rewardXp, todayXp, dailyCap, unlocked,
 *   equipped}}` for the signed-in user only (there is no user id in the path).
 * - `PATCH /rewards` (ENH-0040) `{equipped: <outfit id> | null}` -> `200 {equipped}`. Only an
 *   outfit the user's reward XP has unlocked: otherwise `409 NOT_UNLOCKED` and nothing changes
 *   (also without any reward XP yet). `400 VALIDATION {fields: ['equipped']}` for a missing
 *   key, an id that is not an outfit, or a body that is not JSON. Nothing is spent.
 * - `GET /daily-goal` (ENH-0020) -> `200 {dailyGoal: {goal, today, metToday, daysInRow}}` for
 *   the signed-in user's current Europe/Oslo day. Read-only; rounds write it.
 */
export const me = new Hono<AppEnv>();

me.use('*', requireUser());

me.get('/', async (c) => {
  // requireUser guarantees a user; toPublicUser drops the PIN hash.
  const user = c.var.user!;
  return c.json<MeResponse>({
    user: toPublicUser(user),
    equipped: await getEquipped(c.env.DB, user.id),
  });
});

me.get('/rewards', async (c) => {
  const userId = c.var.user!.id;
  const [state, equipped] = await Promise.all([
    getRewardState(c.env.DB, userId),
    getEquipped(c.env.DB, userId),
  ]);
  return c.json<MyRewardsResponse>({
    rewards: {
      rewardXp: state.rewardXp,
      todayXp: todayXp(state, rewardDay(c.var.now())),
      dailyCap: DAILY_REWARD_XP_CAP,
      unlocked: unlockedIds(state.rewardXp),
      equipped,
    },
  });
});

me.get('/daily-goal', async (c) => {
  const state = await getDailyGoalState(c.env.DB, c.var.user!.id);
  return c.json<DailyGoalResponse>({ dailyGoal: viewFor(state, rewardDay(c.var.now())) });
});

me.patch('/rewards', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return apiError(c, 400, 'VALIDATION', { fields: ['equipped'] });
  }
  const input = validateEquip(body);
  if (!input.ok) return apiError(c, 400, 'VALIDATION', { fields: input.fields });

  const { equipped } = input.value;
  const stored = await setEquipped(c.env.DB, c.var.user!.id, equipped, c.var.now().toISOString());
  if (!stored) return apiError(c, 409, 'NOT_UNLOCKED');
  return c.json<EquipResponse>({ equipped });
});

me.patch('/', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return apiError(c, 400, 'VALIDATION', { fields: ['language'] });
  }

  const input = validateUpdateMe(body);
  if (!input.ok) return apiError(c, 400, 'VALIDATION', { fields: input.fields });
  const { language } = input.value;

  const user = c.var.user!;
  // Saves a write when nothing changes (the client may send the current language).
  if (user.language !== language) {
    const updated = await updateUserLanguage(c.env.DB, user.id, language, c.var.now());
    // The user was deleted after the session was loaded: the session is gone with it.
    if (!updated) return apiError(c, 401, 'AUTH_REQUIRED');
  }
  return c.json<MeResponse>({ user: toPublicUser({ ...user, language }) });
});

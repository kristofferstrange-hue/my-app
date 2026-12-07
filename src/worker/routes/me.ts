import { Hono } from 'hono';
import type { MeResponse } from '../../shared/auth';
import { validateUpdateMe } from '../../shared/me';
import {
  DAILY_REWARD_XP_CAP,
  rewardDay,
  todayXp,
  unlockedIds,
  type MyRewardsResponse,
} from '../../shared/rewards';
import { getRewardState } from '../db/rewards';
import { toPublicUser, updateUserLanguage } from '../db/users';
import { apiError } from '../http/errors';
import { requireUser } from '../middleware/session';
import type { AppEnv } from '../types';

/**
 * The signed-in user's own account, mounted at `/api/me`. Signed out: `401 AUTH_REQUIRED`.
 *
 * - `GET /` (ENH-0002) -> `200 {user}`.
 * - `PATCH /` (ENH-0005) `{language: 'en' | 'nb' | 'fr'}` -> `200 {user}` with the stored language.
 *   `400 VALIDATION {fields: ['language']}` for a missing or unsupported language or a body
 *   that is not JSON. Other keys are ignored: a user can never change their own role,
 *   username or PIN here. The CSRF guard (JSON + same Origin) runs before this router.
 * - `GET /rewards` (ENH-0035) -> `200 {rewards: {rewardXp, todayXp, dailyCap, unlocked}}` for the
 *   signed-in user only (there is no user id in the path). Read-only.
 */
export const me = new Hono<AppEnv>();

me.use('*', requireUser());

me.get('/', (c) => {
  // requireUser guarantees a user; toPublicUser drops the PIN hash.
  return c.json<MeResponse>({ user: toPublicUser(c.var.user!) });
});

me.get('/rewards', async (c) => {
  const state = await getRewardState(c.env.DB, c.var.user!.id);
  return c.json<MyRewardsResponse>({
    rewards: {
      rewardXp: state.rewardXp,
      todayXp: todayXp(state, rewardDay(c.var.now())),
      dailyCap: DAILY_REWARD_XP_CAP,
      unlocked: unlockedIds(state.rewardXp),
    },
  });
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

import { Hono, type Context } from 'hono';
import { findApp } from '../../apps/registry';
import type {
  AnyAppDefinition,
  AppsListResponse,
  ProgressResponse,
  SubmitResultResponse,
} from '../../apps/types';
import { viewFor } from '../../shared/daily-goal';
import { DAILY_REWARD_XP_CAP, rewardDay, todayXp } from '../../shared/rewards';
import { dailyGoalStatement, getDailyGoalState, roundDailyGoalFrom } from '../db/daily-goal';
import {
  findResultByRoundKey,
  getProgress,
  isRoundKeyConflict,
  listProgressForUser,
  saveResult,
  type StoredRoundKey,
} from '../db/progress';
import { getRewardState, rewardStatements, roundRewardFrom } from '../db/rewards';
import {
  RESULT_POLICY,
  lockedUntilAny,
  rateLimited,
  recordFailures,
  resultKey,
} from '../auth/rate-limit';
import { apiError } from '../http/errors';
import { requireUser } from '../middleware/session';
import type { AppEnv } from '../types';
import {
  MAX_RESULT_BYTES,
  PREVIEW_ONLY_APP_IDS,
  applyAppResult,
  enabledApps,
  fieldsFromZodError,
  resolveProgress,
} from './apps-host';

/**
 * Generic learning-app API (TASK-0007, docs/architecture.md sections 2 and 4). Every installed
 * app gets the same routes; an app only supplies its `server` part.
 *
 * - `GET  /api/apps`                  installed apps + the user's xp/level per app, and whether
 *                                     and when they last played it (ENH-0026)
 * - `GET  /api/apps/:appId/progress`  `{progress}`; `initialProgress()` until the first result
 * - `POST /api/apps/:appId/results`   validate with `resultSchema`, run `applyResult`, store the
 *                                     progress + the result + reward XP (ENH-0035) in one batch:
 *                                     `{progress, xpAwarded, reward, dailyGoal?}`; a round with
 *                                     xpAwarded > 0 also counts towards the daily goal (ENH-0020)
 *
 * Signed-in users only (`401 AUTH_REQUIRED`). An app id that is not installed is
 * `404 APP_NOT_FOUND` on every `/api/apps/:appId/*` path. A body that fails `resultSchema` is
 * `400 VALIDATION {fields}` and nothing is written. The CSRF guard runs before these routes.
 *
 * Preview apps (`PREVIEW_ONLY_APP_IDS`) count as installed only where the `PREVIEW_APPS` var
 * lists them (ENH-0010). None right now; "Tell the time" is released everywhere.
 *
 * Idempotency (BUG-0044, migration 0008). The game host (`AppHost.submitResult`) sends an
 * `Idempotency-Key: <uuid>` header with every result: a new UUID per submission, reused only
 * when the same body is resent after a failure ("Try again"). The key is stored in
 * `app_results.round_key`, unique per user. A request whose key this user already stored is a
 * replay: nothing is written, and the answer is `200` with the current progress, the first
 * save's `xpAwarded`, the current reward track with no "new" flags, and (for a round that
 * counted) the current daily goal with `justMet: false`. Two requests with the same key at the
 * same time: the loser's batch fails on the unique index, is rolled back, and is answered as a
 * replay. A key that is not a UUID is `400 VALIDATION {fields: ['roundKey']}`. No header (a page
 * still open from v0.13.0) saves the round as before. Games never see the key.
 *
 * Rate limit (ENH-0024): at most 60 saved rounds per user per minute (`p:<userId>`,
 * RESULT_POLICY). Checked after the replay lookup and before any write; a locked user gets
 * `429 RATE_LIMITED {retryAfter}` + `Retry-After` and nothing is written. Only rounds that were
 * actually saved count: replays, validation errors and refused requests do not. The game host
 * shows its usual "could not save" with Try again, which resends the same key.
 */
export function createAppsRoutes(
  apps: readonly AnyAppDefinition[],
  previewOnly: ReadonlySet<string> = PREVIEW_ONLY_APP_IDS,
) {
  const routes = new Hono<AppEnv>();
  routes.use('*', requireUser());

  const appsFor = (c: Context<AppEnv>) => enabledApps(apps, c.env.PREVIEW_APPS, previewOnly);
  const appOf = (c: Context<AppEnv>) => findApp(appsFor(c), c.req.param('appId') ?? '');

  routes.use('/:appId/*', async (c, next) => {
    if (!appOf(c)) return apiError(c, 404, 'APP_NOT_FOUND');
    return next();
  });

  routes.get('/', async (c) => {
    const userId = c.var.user!.id;
    const stored = new Map((await listProgressForUser(c.env.DB, userId)).map((p) => [p.appId, p]));
    const list = appsFor(c).map((app) => {
      const row = stored.get(app.id) ?? null;
      const progress = resolveProgress(app, row);
      // ENH-0026: the progress row is only written by a saved round (saveResult), and its
      // updated_at is that round's time. So "has a row" is "has played", whatever the XP.
      return {
        id: app.id,
        version: app.version,
        xp: progress.xp,
        level: progress.level,
        played: row !== null,
        lastPlayedAt: row?.updatedAt ?? null,
      };
    });
    return c.json<AppsListResponse>({ apps: list });
  });

  routes.get('/:appId/progress', async (c) => {
    const app = appOf(c)!;
    const stored = await getProgress(c.env.DB, c.var.user!.id, app.id);
    return c.json<ProgressResponse>({ progress: resolveProgress(app, stored) });
  });

  routes.post('/:appId/results', async (c) => {
    const app = appOf(c)!;
    const keyHeader = c.req.header(IDEMPOTENCY_HEADER);
    if (keyHeader !== undefined && !UUID.test(keyHeader)) {
      return apiError(c, 400, 'VALIDATION', { fields: ['roundKey'] });
    }
    const roundKey = keyHeader?.toLowerCase() ?? null;
    const declared = Number(c.req.header('content-length') ?? 0);
    if (declared > MAX_RESULT_BYTES) return apiError(c, 400, 'VALIDATION', { fields: ['body'] });
    const text = await c.req.text();
    if (text.length > MAX_RESULT_BYTES) return apiError(c, 400, 'VALIDATION', { fields: ['body'] });
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return apiError(c, 400, 'VALIDATION', { fields: ['body'] });
    }

    const parsed = app.server.resultSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(c, 400, 'VALIDATION', { fields: fieldsFromZodError(parsed.error) });
    }

    const userId = c.var.user!.id;
    const now = c.var.now();
    const replay = async (stored: StoredRoundKey) => {
      if (stored.appId !== app.id) return apiError(c, 409, 'CONFLICT');
      return c.json<SubmitResultResponse>(await replayAnswer(c.env.DB, app, userId, stored, now));
    };
    if (roundKey) {
      const stored = await findResultByRoundKey(c.env.DB, userId, roundKey);
      if (stored) return replay(stored);
    }
    // ENH-0024: one read; a replay above never gets here, so it neither counts nor is refused.
    const limitKey = resultKey(userId);
    const locked = await lockedUntilAny(c.env.DB, [limitKey], now);
    if (locked) return rateLimited(c, locked, now);

    const prev = resolveProgress(app, await getProgress(c.env.DB, userId, app.id));
    const { next, xpAwarded } = applyAppResult(app, prev, parsed.data, now);
    // ENH-0035: every game's XP also climbs the reward track (daily cap), in the same batch,
    // from the server's xpAwarded only. Nothing in the body is read for this.
    const today = rewardDay(now);
    const rewardStmts = rewardStatements(c.env.DB, {
      userId,
      xpAwarded,
      day: today,
      ts: now.toISOString(),
    });
    // ENH-0020: a round with XP counts towards today's goal, atomically in the same batch. Only
    // the server's xpAwarded decides; a 0 XP round writes nothing here.
    const counts = xpAwarded > 0;
    const goalStmts = counts
      ? [dailyGoalStatement(c.env.DB, { userId, today, ts: now.toISOString() })]
      : [];
    // Stores the parsed result (unknown keys stripped by the schema), not the raw body.
    let saved: Awaited<ReturnType<typeof saveResult>>;
    try {
      saved = await saveResult(
        c.env.DB,
        {
          userId,
          appId: app.id,
          schemaVersion: app.version,
          progress: next,
          result: parsed.data,
          xpAwarded,
          roundKey,
        },
        now,
        [...rewardStmts, ...goalStmts],
      );
    } catch (error) {
      // BUG-0044: the same key won a race with this request. The batch rolled back as a whole.
      if (!roundKey || !isRoundKeyConflict(error)) throw error;
      const stored = await findResultByRoundKey(c.env.DB, userId, roundKey);
      if (!stored) throw error;
      return replay(stored);
    }
    // ENH-0024: only a saved round counts (a lost race above was answered as a replay).
    await recordFailures(c.env.DB, [[limitKey, RESULT_POLICY]], now);
    const { reward } = roundRewardFrom(saved.extra[0], saved.extra[1]);
    const { xp, level, data } = saved.progress;
    const answer: SubmitResultResponse = { progress: { xp, level, data }, xpAwarded, reward };
    if (counts) answer.dailyGoal = roundDailyGoalFrom(saved.extra[2], today).dailyGoal;
    return c.json<SubmitResultResponse>(answer);
  });

  return routes;
}

/** BUG-0044: set by the game host on `POST /api/apps/:appId/results`. */
export const IDEMPOTENCY_HEADER = 'Idempotency-Key';

/** Any RFC 4122 style UUID (the host sends `crypto.randomUUID()`), in either case. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * BUG-0044: the answer to a resent round that is already stored. Writes nothing. The kid sees
 * the first save's XP and today's state; any "new reward" or "goal reached" notice the lost
 * answer carried is not repeated (the reward itself is on My rewards).
 */
async function replayAnswer(
  db: D1Database,
  app: AnyAppDefinition,
  userId: number,
  stored: StoredRoundKey,
  now: Date,
): Promise<SubmitResultResponse> {
  const today = rewardDay(now);
  const [progress, rewardState] = await Promise.all([
    getProgress(db, userId, app.id),
    getRewardState(db, userId),
  ]);
  const { xp, level, data } = resolveProgress(app, progress);
  const answer: SubmitResultResponse = {
    progress: { xp, level, data },
    xpAwarded: stored.xpAwarded,
    reward: {
      xpAdded: 0,
      capped: todayXp(rewardState, today) >= DAILY_REWARD_XP_CAP,
      capReachedNow: false,
      unlocked: [],
    },
  };
  if (stored.xpAwarded > 0) {
    answer.dailyGoal = {
      view: viewFor(await getDailyGoalState(db, userId), today),
      justMet: false,
    };
  }
  return answer;
}

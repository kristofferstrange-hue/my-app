import { Hono, type Context } from 'hono';
import { findApp } from '../../apps/registry';
import type {
  AnyAppDefinition,
  AppsListResponse,
  ProgressResponse,
  SubmitResultResponse,
} from '../../apps/types';
import { rewardDay } from '../../shared/rewards';
import { dailyGoalStatement, roundDailyGoalFrom } from '../db/daily-goal';
import { getProgress, listProgressForUser, saveResult } from '../db/progress';
import { rewardStatements, roundRewardFrom } from '../db/rewards';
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
    const saved = await saveResult(
      c.env.DB,
      {
        userId,
        appId: app.id,
        schemaVersion: app.version,
        progress: next,
        result: parsed.data,
        xpAwarded,
      },
      now,
      [...rewardStmts, ...goalStmts],
    );
    const { reward } = roundRewardFrom(saved.extra[0], saved.extra[1]);
    const { xp, level, data } = saved.progress;
    const answer: SubmitResultResponse = { progress: { xp, level, data }, xpAwarded, reward };
    if (counts) answer.dailyGoal = roundDailyGoalFrom(saved.extra[2], today).dailyGoal;
    return c.json<SubmitResultResponse>(answer);
  });

  return routes;
}

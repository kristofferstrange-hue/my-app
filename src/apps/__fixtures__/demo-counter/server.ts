import { z } from '../../../shared/zod';
import type { AppProgress, AppServer } from '../../types';

/**
 * TEST-ONLY fixture app (TASK-0007). Never registered in `src/apps/registry.ts`; tests inject
 * it (`createApp({ apps: [demoCounter] })`, `<AppHost apps={[...]} />`). It shows the shape a
 * real app's `server.ts` takes: the client reports what happened, the server decides the XP.
 */
export const demoCounterResult = z
  .object({
    /** Questions in the round. */
    total: z.number().int().min(1).max(10),
    correct: z.number().int().min(0).max(10),
  })
  .refine((r) => r.correct <= r.total, { path: ['correct'], message: 'correct > total' });

export type DemoCounterResult = z.infer<typeof demoCounterResult>;

export interface DemoCounterData {
  rounds: number;
  best: number;
  lastPlayedAt: string | null;
}

export const XP_PER_CORRECT = 10;
export const XP_PER_LEVEL = 100;

export const demoCounterServer: AppServer<DemoCounterResult, DemoCounterData> = {
  resultSchema: demoCounterResult,
  initialProgress: () => ({ xp: 0, level: 1, data: { rounds: 0, best: 0, lastPlayedAt: null } }),
  applyResult(prev: AppProgress<DemoCounterData>, result: DemoCounterResult, now: Date) {
    // Bounded by the schema: at most 10 correct, so at most 100 XP per round.
    const xpAwarded = result.correct * XP_PER_CORRECT;
    const xp = prev.xp + xpAwarded;
    return {
      xpAwarded,
      next: {
        xp,
        level: Math.floor(xp / XP_PER_LEVEL) + 1,
        data: {
          rounds: prev.data.rounds + 1,
          best: Math.max(prev.data.best, result.correct),
          lastPlayedAt: now.toISOString(),
        },
      },
    };
  },
  // Version 1 stored only `{ rounds }`.
  migrate: (_from, data) => {
    const old = (data ?? {}) as { rounds?: unknown };
    return {
      rounds: typeof old.rounds === 'number' ? old.rounds : 0,
      best: 0,
      lastPlayedAt: null,
    };
  },
};

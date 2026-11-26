import { z } from '../../shared/zod';
import { describe, expect, it } from 'vitest';
import { demoCounter } from '../../apps/__fixtures__/demo-counter/manifest';
import { defineApp } from '../../apps/types';
import type { StoredProgress } from '../db/progress';
import { AppContractError, applyAppResult, fieldsFromZodError, resolveProgress } from './apps-host';

const T = new Date('2026-11-26T12:00:00.000Z');

function row(schemaVersion: number, data: unknown): StoredProgress {
  return {
    userId: 1,
    appId: 'demo-counter',
    schemaVersion,
    xp: 40,
    level: 1,
    data,
    updatedAt: T.toISOString(),
  };
}

describe('resolveProgress', () => {
  it('uses the stored row for the current version', () => {
    expect(
      resolveProgress(demoCounter, row(2, { rounds: 3, best: 2, lastPlayedAt: null })),
    ).toEqual({ xp: 40, level: 1, data: { rounds: 3, best: 2, lastPlayedAt: null } });
  });

  it('without migrate, older data is replaced by the initial data but xp and level stay', () => {
    const noMigrate = defineApp({
      ...demoCounter,
      server: { ...demoCounter.server, migrate: undefined },
    });
    expect(resolveProgress(noMigrate, row(1, { rounds: 3 }))).toEqual({
      xp: 40,
      level: 1,
      data: { rounds: 0, best: 0, lastPlayedAt: null },
    });
  });

  it('refuses data from a newer version', () => {
    expect(() => resolveProgress(demoCounter, row(3, {}))).toThrow(AppContractError);
  });
});

describe('applyAppResult', () => {
  const prev = demoCounter.server.initialProgress();
  const withReducer = (applyResult: (typeof demoCounter)['server']['applyResult']) =>
    defineApp({ ...demoCounter, server: { ...demoCounter.server, applyResult } });

  it('passes a valid reducer result through', () => {
    expect(applyAppResult(demoCounter, prev, { total: 2, correct: 1 }, T).xpAwarded).toBe(10);
  });

  it.each([
    ['negative XP', () => ({ next: prev, xpAwarded: -1 })],
    ['fractional XP', () => ({ next: prev, xpAwarded: 1.5 })],
    ['XP above the ceiling', () => ({ next: prev, xpAwarded: 1001 })],
    ['a negative level', () => ({ next: { ...prev, level: -1 }, xpAwarded: 0 })],
    ['missing data', () => ({ next: { xp: 0, level: 1, data: undefined as never }, xpAwarded: 0 })],
  ])('rejects %s', (_name, reducer) => {
    expect(() => applyAppResult(withReducer(reducer), prev, {}, T)).toThrow(AppContractError);
  });
});

describe('fieldsFromZodError', () => {
  it('joins nested paths and names a root problem "body"', () => {
    const schema = z.object({ answers: z.array(z.object({ given: z.number() })).max(1) });
    const nested = schema.safeParse({ answers: [{ given: 'x' }] });
    expect(nested.success || fieldsFromZodError(nested.error)).toEqual(['answers.0.given']);
    const root = schema.safeParse(42);
    expect(root.success || fieldsFromZodError(root.error)).toEqual(['body']);
  });
});

import { describe, expect, it } from 'vitest';
import { demoCounter } from './__fixtures__/demo-counter/manifest';
import { demoCounterServer } from './__fixtures__/demo-counter/server';
import { checkApps } from './check';
import { APP_MANIFESTS, CLIENT_LOADERS, ICON_URLS, buildManifests } from './client';
import { APPS, findApp } from './registry';
import { defineApp } from './types';

const ok = { clientIds: new Set(['demo-counter']), iconIds: new Set(['demo-counter']) };

describe('the real registry (src/apps/registry.ts)', () => {
  it('every installed app is complete: id, version, i18n keys, client/App.tsx, icon.svg', () => {
    const problems = checkApps(APPS, {
      clientIds: new Set(CLIENT_LOADERS.keys()),
      iconIds: new Set(ICON_URLS.keys()),
    });
    expect(problems, problems.join('\n')).toEqual([]);
  });

  it('the client manifests are the registered apps, in order', () => {
    expect(APP_MANIFESTS.map((m) => m.id)).toEqual(APPS.map((a) => a.id));
  });

  it('never contains the test fixture app', () => {
    expect(findApp(APPS, 'demo-counter')).toBeUndefined();
  });
});

describe('checkApps', () => {
  it('accepts a complete app', () => {
    expect(checkApps([demoCounter], ok)).toEqual([]);
  });

  it('names every problem', () => {
    const bad = defineApp({
      ...demoCounter,
      id: 'Bad_Id',
      version: 0,
      i18n: { en: { title: 'T' }, nb: { title: '', description: 'B' } },
    });
    expect(checkApps([bad, demoCounter, demoCounter], ok)).toEqual([
      'Bad_Id: id must be kebab-case, 2 to 40 characters',
      'Bad_Id: version must be a whole number >= 1',
      'Bad_Id: "description" is missing in en',
      'Bad_Id: "title" is missing in nb',
      // ENH-0041: French is offered (preview), so every app needs it.
      'Bad_Id: "title" is missing in fr',
      'Bad_Id: "description" is missing in fr',
      'Bad_Id: no src/apps/Bad_Id/client/App.tsx',
      'Bad_Id: no src/apps/Bad_Id/icon.svg',
      'demo-counter: registered twice',
    ]);
  });
});

describe('buildManifests', () => {
  it('joins a definition with its lazy client and icon', async () => {
    const load = async () => import('./__fixtures__/demo-counter/client/App');
    const [manifest] = buildManifests(
      [demoCounter],
      new Map([['demo-counter', load]]),
      new Map([['demo-counter', '/icon.svg']]),
    );
    expect(manifest).toMatchObject({ id: 'demo-counter', version: 2, icon: '/icon.svg' });
    expect(typeof (await manifest!.loadClient()).default).toBe('function');
  });

  it('fails loudly for a registered app without a client', () => {
    expect(() => buildManifests([demoCounter], new Map(), new Map())).toThrow(
      /demo-counter.*client\/App\.tsx/,
    );
  });
});

describe('fixture app server (example of an app reducer)', () => {
  const T = new Date('2026-11-26T12:00:00.000Z');

  it('awards 10 XP per correct answer and levels up every 100 XP', () => {
    const start = demoCounterServer.initialProgress();
    const { next, xpAwarded } = demoCounterServer.applyResult(
      { ...start, xp: 95 },
      { total: 4, correct: 3 },
      T,
    );
    expect(xpAwarded).toBe(30);
    expect(next).toEqual({
      xp: 125,
      level: 2,
      data: { rounds: 1, best: 3, lastPlayedAt: T.toISOString() },
    });
  });

  it('the schema bounds what a client can claim', () => {
    const schema = demoCounterServer.resultSchema;
    expect(schema.safeParse({ total: 10, correct: 10 }).success).toBe(true);
    expect(schema.safeParse({ total: 11, correct: 11 }).success).toBe(false);
    expect(schema.safeParse({ total: 3, correct: 4 }).success).toBe(false);
    expect(schema.safeParse({ total: 3, correct: -1 }).success).toBe(false);
  });
});

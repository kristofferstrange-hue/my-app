import { describe, expect, it } from 'vitest';
import { demoCounter } from './__fixtures__/demo-counter/manifest';
import { demoCounterServer } from './__fixtures__/demo-counter/server';
import { checkApps } from './check';
import { APP_MANIFESTS, CLIENT_LOADERS, ICON_URLS, TEXT_FILES, buildManifests } from './client';
import { gameTexts } from './test-i18n';
import type { Locale } from '../shared/i18n/locales';
import { APPS, findApp } from './registry';
import { defineApp } from './types';

const ok = {
  clientIds: new Set(['demo-counter']),
  iconIds: new Set(['demo-counter']),
  textLocales: new Map([['demo-counter', new Set<Locale>(['en', 'nb', 'fr'])]]),
};

describe('the real registry (src/apps/registry.ts)', () => {
  it('every installed app is complete: id, version, card and game texts, client, icon', () => {
    const problems = checkApps(APPS, {
      clientIds: new Set(CLIENT_LOADERS.keys()),
      iconIds: new Set(ICON_URLS.keys()),
      textLocales: new Map([...TEXT_FILES].map(([id, files]) => [id, new Set(files.keys())])),
    });
    expect(problems, problems.join('\n')).toEqual([]);
  });

  it('the client manifests are the registered apps, in order', () => {
    expect(APP_MANIFESTS.map((m) => m.id)).toEqual(APPS.map((a) => a.id));
  });

  it.each(APP_MANIFESTS.map((m) => [m.id, m] as const))(
    '%s: loadTexts brings every language on disk, without the card texts (ENH-0061)',
    async (id, manifest) => {
      const texts = await manifest.loadTexts();
      expect(texts).toEqual(gameTexts(id));
      for (const catalog of Object.values(texts)) {
        expect(catalog).not.toHaveProperty('title');
        expect(catalog).not.toHaveProperty('description');
      }
    },
  );

  // One static import is enough for the bundler to put a game's texts back in the main chunk
  // (ADR-0007), without anything else failing.
  it('no app code imports the big text files statically', () => {
    const sources = import.meta.glob<string>('/src/**/*.{ts,tsx}', {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    const offenders = Object.entries(sources)
      .filter(([path]) => !/\.test\.tsx?$/.test(path) && path !== '/src/apps/test-i18n.ts')
      .filter(
        ([path, code]) =>
          /from\s+['"][^'"]*test-i18n['"]/.test(code) ||
          (path.startsWith('/src/apps/') &&
            /^import\s+(?!type\b)[^;]*['"][^'"]*i18n\/(?!card\.)[^'"]*\.json['"]/m.test(code)),
      )
      .map(([path]) => path);
    expect(offenders).toEqual([]);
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
      card: { en: { title: 'T' }, nb: { title: '', description: 'B' } },
    });
    const textLocales = new Map([...ok.textLocales, ['Bad_Id', new Set<Locale>(['en', 'nb'])]]);
    expect(checkApps([bad, demoCounter, demoCounter], { ...ok, textLocales })).toEqual([
      'Bad_Id: id must be kebab-case, 2 to 40 characters',
      'Bad_Id: version must be a whole number >= 1',
      'Bad_Id: "description" is missing in en',
      'Bad_Id: "title" is missing in nb',
      // ENH-0041: French is offered, so every app needs it.
      'Bad_Id: "title" is missing in fr',
      'Bad_Id: "description" is missing in fr',
      'Bad_Id: no src/apps/Bad_Id/i18n/fr.json',
      'Bad_Id: no src/apps/Bad_Id/client/App.tsx',
      'Bad_Id: no src/apps/Bad_Id/icon.svg',
      'demo-counter: registered twice',
    ]);
  });
});

describe('buildManifests', () => {
  const nb = async () => ({ play: 'Spill' });
  const texts = new Map([
    [
      'demo-counter',
      new Map<Locale, () => Promise<Record<string, unknown>>>([
        ['en', async () => ({ play: 'Play' })],
        ['nb', nb],
      ]),
    ],
  ]);

  it('joins a definition with its lazy client, icon and texts', async () => {
    const load = async () => import('./__fixtures__/demo-counter/client/App');
    const [manifest] = buildManifests(
      [demoCounter],
      new Map([['demo-counter', load]]),
      new Map([['demo-counter', '/icon.svg']]),
      texts,
    );
    expect(manifest).toMatchObject({ id: 'demo-counter', version: 2, icon: '/icon.svg' });
    expect(typeof (await manifest!.loadClient()).default).toBe('function');
    expect(await manifest!.loadTexts()).toEqual({ en: { play: 'Play' }, nb: { play: 'Spill' } });
  });

  it('one language that fails to load fails them all', async () => {
    const load = async () => import('./__fixtures__/demo-counter/client/App');
    const broken = new Map([
      [
        'demo-counter',
        new Map([
          ...texts.get('demo-counter')!,
          ['fr', () => Promise.reject(new Error('offline'))],
        ]),
      ],
    ]) as typeof texts;
    const [manifest] = buildManifests(
      [demoCounter],
      new Map([['demo-counter', load]]),
      new Map(),
      broken,
    );
    await expect(manifest!.loadTexts()).rejects.toThrow('offline');
  });

  it('fails loudly for a registered app without a client', () => {
    expect(() => buildManifests([demoCounter], new Map(), new Map())).toThrow(
      /demo-counter.*client\/App\.tsx/,
    );
  });

  it('fails loudly for a registered app without texts', () => {
    const load = async () => import('./__fixtures__/demo-counter/client/App');
    expect(() =>
      buildManifests([demoCounter], new Map([['demo-counter', load]]), new Map(), new Map()),
    ).toThrow(/demo-counter.*i18n/);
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

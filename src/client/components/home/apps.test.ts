import { describe, expect, it } from 'vitest';
import { demoCounter } from '../../../apps/__fixtures__/demo-counter/manifest';
import { toManifest } from '../../../apps/client';
import type { AnyAppManifest } from '../../../apps/types';
import { joinApps } from './apps';

const loader = (() => Promise.reject(new Error('not used'))) as AnyAppManifest['loadClient'];
const counter = toManifest(demoCounter, loader, '');
const other = toManifest({ ...demoCounter, id: 'other-app' }, loader, '');

describe('joinApps', () => {
  it('one card per app known to both the bundle and the API, in registry order', () => {
    const cards = joinApps(
      [counter, other],
      [
        { id: 'other-app', version: 1, xp: 0, level: 1 },
        { id: 'demo-counter', version: 2, xp: 140, level: 3 },
      ],
    );
    expect(cards.map((c) => [c.manifest.id, c.xp, c.level, c.isNew])).toEqual([
      ['demo-counter', 140, 3, false],
      ['other-app', 0, 1, true],
    ]);
  });

  it('leaves out apps the API does not list, and API ids without a bundled client', () => {
    expect(joinApps([counter], [])).toEqual([]);
    expect(joinApps([], [{ id: 'demo-counter', version: 2, xp: 5, level: 1 }])).toEqual([]);
  });
});

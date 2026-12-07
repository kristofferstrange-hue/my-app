import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { APPS } from '../../../apps/registry';
import type { AdminAppProgress, AdminUser } from '../../../shared/admin';
import type { Locale } from '../../../shared/i18n/locales';
import { createI18n } from '../../i18n';
import { UserList } from './UserList';
import { daysAgo, daysAgoKey, type ProgressView } from './UserProgress';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** ENH-0018: the "Progress" toggle on each admin user card. */

const NOW = new Date('2026-12-07T12:00:00.000Z');
const CREATED = '2026-11-26T12:00:00.000Z';
const KARI: AdminUser = {
  id: 2,
  username: 'kari',
  role: 'learner',
  language: 'nb',
  createdAt: CREATED,
};
const OLA: AdminUser = { ...KARI, id: 3, username: 'ola' };
const KARI_APPS: AdminAppProgress[] = [
  // Midday UTC, so these are "today" and "3 days ago" in every test machine's time zone.
  { appId: 'math', level: 2, xp: 30, lastPlayedAt: '2026-12-07T11:00:00.000Z' },
  { appId: 'tell-time', level: 4, xp: 250, lastPlayedAt: '2026-12-04T12:00:00.000Z' },
];

const ready = (): ProgressView => ({
  status: 'ready',
  byUser: new Map([[KARI.id, KARI_APPS]]),
  loadedAt: NOW,
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(lng: Locale, progress: ProgressView, users = [KARI, OLA]) {
  const i18n = createI18n({ lng, apps: APPS });
  act(() =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <UserList users={users} progress={progress} now={NOW} />
      </I18nextProvider>,
    ),
  );
}

function toggle(label: string): HTMLButtonElement {
  const button = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (!button) throw new Error(`no button "${label}"`);
  return button;
}

function panel(button: HTMLButtonElement): HTMLElement | null {
  return document.getElementById(button.getAttribute('aria-controls') ?? '');
}

describe('daysAgo', () => {
  it('counts calendar days in the given time zone, never below 0', () => {
    expect(daysAgo('2026-12-07T00:30:00.000Z', NOW, 'UTC')).toBe(0);
    expect(daysAgo('2026-12-06T23:30:00.000Z', NOW, 'UTC')).toBe(1);
    // 23:30 UTC on Dec 6 is already Dec 7 in Oslo.
    expect(daysAgo('2026-12-06T23:30:00.000Z', NOW, 'Europe/Oslo')).toBe(0);
    expect(daysAgo('2026-11-27T12:00:00.000Z', NOW, 'UTC')).toBe(10);
    expect(daysAgo('2026-12-08T12:00:00.000Z', NOW, 'UTC')).toBe(0);
    expect(daysAgo('not a date', NOW)).toBeNull();
  });

  it('says today / yesterday / N days ago in the UI language', () => {
    const say = (lng: Locale, days: number) =>
      createI18n({ lng }).t(daysAgoKey(days), { ns: 'admin', count: days });
    expect([0, 1, 3].map((d) => say('en', d))).toEqual(['today', 'yesterday', '3 days ago']);
    expect([0, 1, 2, 3].map((d) => say('nb', d))).toEqual([
      'i dag',
      'i går',
      'for 2 dager siden',
      'for 3 dager siden',
    ]);
  });
});

describe('UserList progress (ENH-0018)', () => {
  it('"Progress" opens the games played: name, level, XP and last played (en)', () => {
    render('en', ready());
    const button = toggle('Progress for kari');
    expect(button.textContent).toBe('Progress');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(panel(button)).toBeNull();

    act(() => button.click());
    expect(button.getAttribute('aria-expanded')).toBe('true');
    const shown = panel(button);
    expect(shown?.getAttribute('aria-label')).toBe('Games kari has played');
    const games = [...(shown?.querySelectorAll('li') ?? [])];
    expect(games.map((g) => g.querySelector('p')?.textContent)).toEqual(['Math', 'Tell the time']);
    expect(games[0]?.textContent).toContain('Level2');
    expect(games[0]?.textContent).toContain('XP30');
    expect(games[0]?.textContent).toMatch(/Last played.*\(today\)$/);
    expect(games[1]?.textContent).toMatch(/Level4.*XP250.*\(3 days ago\)$/);
    expect(games[1]?.querySelector('time')?.getAttribute('datetime')).toBe(
      '2026-12-04T12:00:00.000Z',
    );

    act(() => button.click());
    expect(panel(button)).toBeNull();
  });

  it('a user who has not played anything: "Has not played yet" (nb: "Har ikke spilt ennå")', () => {
    render('en', ready());
    act(() => toggle('Progress for ola').click());
    expect(panel(toggle('Progress for ola'))?.textContent).toBe('Has not played yet.');

    render('nb', ready());
    const nb = toggle('Fremgang for ola');
    expect(nb.textContent).toBe('Fremgang');
    expect(panel(nb)?.textContent).toBe('Har ikke spilt ennå.');
  });

  it('nb: translated game names, labels and relative dates', () => {
    render('nb', ready());
    act(() => toggle('Fremgang for kari').click());
    const shown = panel(toggle('Fremgang for kari'));
    expect(shown?.textContent).toContain('Matte');
    expect(shown?.textContent).toContain('Nivå2');
    expect(shown?.textContent).toMatch(/Sist spilt.*\(i dag\)/);
    expect(shown?.textContent).toMatch(/\(for 3 dager siden\)/);
  });

  it('shows a game id this build does not know instead of failing', () => {
    render('en', {
      status: 'ready',
      byUser: new Map([[KARI.id, [{ ...KARI_APPS[0]!, appId: 'old-game' }]]]),
      loadedAt: NOW,
    });
    act(() => toggle('Progress for kari').click());
    expect(panel(toggle('Progress for kari'))?.querySelector('p')?.textContent).toBe('old-game');
  });

  it('shows loading and error states inside the panel', () => {
    render('en', { status: 'loading' });
    act(() => toggle('Progress for kari').click());
    expect(panel(toggle('Progress for kari'))?.textContent).toBe('Loading progress...');

    render('en', { status: 'error', code: 'NETWORK' });
    expect(panel(toggle('Progress for kari'))?.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('without progress there is no Progress button', () => {
    const i18n = createI18n({ lng: 'en', apps: APPS });
    act(() =>
      root.render(
        <I18nextProvider i18n={i18n}>
          <UserList users={[KARI]} />
        </I18nextProvider>,
      ),
    );
    expect(container.querySelector('button')).toBeNull();
  });
});

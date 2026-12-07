import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SoundProvider, type AudioEngine } from '../../audio';
import type { SettingsStorage } from '../../audio/settings';
import { createI18n } from '../../i18n';
import type { Locale } from '../../../shared/i18n/locales';
import { SoundToggles } from '.';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function stubReducedMotion(reduced: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce') && reduced,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

function fakeEngine() {
  return {
    gesture: vi.fn(),
    setSounds: vi.fn(),
    setMusic: vi.fn(),
    setHidden: vi.fn(),
    playSound: vi.fn(),
    musicPlaying: false,
  } satisfies AudioEngine;
}

function memoryStorage(): SettingsStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

let container: HTMLDivElement;
let root: Root;
let engine: ReturnType<typeof fakeEngine>;
let storage: ReturnType<typeof memoryStorage>;

beforeEach(() => {
  stubReducedMotion(false);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  engine = fakeEngine();
  storage = memoryStorage();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function render(userId: number | null, lng: Locale = 'en') {
  act(() =>
    root.render(
      <I18nextProvider i18n={createI18n({ lng })}>
        <SoundProvider userId={userId} engine={engine} storage={storage}>
          <SoundToggles />
          <button type="button">Next</button>
        </SoundProvider>
      </I18nextProvider>,
    ),
  );
}

const music = () => container.querySelector<HTMLButtonElement>('[data-testid="toggle-music"]')!;
const sounds = () => container.querySelector<HTMLButtonElement>('[data-testid="toggle-sounds"]')!;
const click = (el: Element) =>
  act(() => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));

describe('SoundToggles (ENH-0030)', () => {
  it('two real toggle buttons in a labelled group: Music off, Sounds on by default', () => {
    render(1);
    const group = container.querySelector('[role="group"]')!;
    expect(group.getAttribute('aria-label')).toBe('Sound');
    expect(music().getAttribute('aria-pressed')).toBe('false');
    expect(sounds().getAttribute('aria-pressed')).toBe('true');
    // Icon and text, not colour alone.
    expect(music().textContent).toBe('MusicOff');
    expect(sounds().textContent).toBe('SoundsOn');
    expect(music().querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(engine.setMusic).toHaveBeenLastCalledWith(false);
    expect(engine.setSounds).toHaveBeenLastCalledWith(true);
  });

  it('Sounds starts off when the device asks for less motion', () => {
    stubReducedMotion(true);
    render(1);
    expect(sounds().getAttribute('aria-pressed')).toBe('false');
  });

  it.each([
    ['nb', 'Lyd', 'Musikk', 'Lyder', 'Av'],
    ['fr', 'Son', 'Musique', 'Sons', 'Non'],
  ] as const)('is translated (%s)', (lng, label, m, s, off) => {
    render(1, lng);
    expect(container.querySelector('[role="group"]')!.getAttribute('aria-label')).toBe(label);
    expect(music().querySelector('.sound-toggle__name')!.textContent).toBe(m);
    expect(sounds().querySelector('.sound-toggle__name')!.textContent).toBe(s);
    expect(music().querySelector('.sound-toggle__state')!.textContent).toBe(off);
  });

  it('a tap toggles, tells the engine in the same tap, and is stored for this kid', () => {
    render(5);
    click(music());
    expect(music().getAttribute('aria-pressed')).toBe('true');
    expect(engine.setMusic).toHaveBeenCalledWith(true);
    expect(JSON.parse(storage.data.get('skillquest.sound.v1.5')!)).toEqual({
      music: true,
      sounds: true,
    });
    click(sounds());
    expect(sounds().getAttribute('aria-pressed')).toBe('false');
    expect(JSON.parse(storage.data.get('skillquest.sound.v1.5')!)).toEqual({
      music: true,
      sounds: false,
    });
  });

  it('is remembered after a reload, and another kid gets their own settings', () => {
    storage.data.set('skillquest.sound.v1.5', '{"music":true,"sounds":false}');
    render(5);
    expect(music().getAttribute('aria-pressed')).toBe('true');
    expect(sounds().getAttribute('aria-pressed')).toBe('false');
    render(6); // another kid signs in on the same tablet
    expect(music().getAttribute('aria-pressed')).toBe('false');
    expect(sounds().getAttribute('aria-pressed')).toBe('true');
    expect(engine.setMusic).toHaveBeenLastCalledWith(false);
  });

  it('signing out stops the music and silences everything', () => {
    storage.data.set('skillquest.sound.v1.5', '{"music":true,"sounds":true}');
    render(5);
    expect(engine.setMusic).toHaveBeenLastCalledWith(true);
    render(null);
    expect(engine.setMusic).toHaveBeenLastCalledWith(false);
    expect(engine.setSounds).toHaveBeenLastCalledWith(false);
    expect(container.querySelector('[role="group"]')).not.toBeNull();
  });

  it('taps unlock audio and buttons click; a hidden page tells the engine', () => {
    render(1);
    const next = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Next')!;
    click(next);
    expect(engine.gesture).toHaveBeenCalled();
    expect(engine.playSound).toHaveBeenCalledWith('click');

    engine.playSound.mockClear();
    click(container); // not a button: no click sound
    expect(engine.playSound).not.toHaveBeenCalled();

    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(engine.setHidden).toHaveBeenLastCalledWith(true);
    hidden.mockReturnValue('visible');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(engine.setHidden).toHaveBeenLastCalledWith(false);
  });

  it('renders nothing outside a SoundProvider', () => {
    act(() =>
      root.render(
        <I18nextProvider i18n={createI18n({ lng: 'en' })}>
          <SoundToggles />
        </I18nextProvider>,
      ),
    );
    expect(container.innerHTML).toBe('');
  });
});

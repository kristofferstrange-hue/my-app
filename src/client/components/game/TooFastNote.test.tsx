import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createI18n } from '../../i18n';
import { TooFastNote, tooFastCount } from '.';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(correct: number, counted: number, lng: 'en' | 'nb' | 'fr' = 'en') {
  act(() =>
    root.render(
      <I18nextProvider i18n={createI18n({ lng })}>
        <TooFastNote correct={correct} counted={counted} />
      </I18nextProvider>,
    ),
  );
  return container.querySelector('[data-testid="game-too-fast"]');
}

describe('tooFastCount (ENH-0037)', () => {
  it('is right answers minus counted ones, never negative, 0 when unknown', () => {
    expect(tooFastCount(10, 7)).toBe(3);
    expect(tooFastCount(5, 5)).toBe(0);
    expect(tooFastCount(3, 5)).toBe(0);
    expect(tooFastCount(10, undefined)).toBe(0);
    expect(tooFastCount(null, 2)).toBe(0);
  });
});

describe('TooFastNote (ENH-0037)', () => {
  it('shows "N answers were too fast to count" as a plain paragraph', () => {
    const p = render(10, 7);
    expect(p?.tagName).toBe('P');
    expect(p?.getAttribute('role')).toBeNull();
    expect(p?.textContent).toBe('3 answers were too fast to count. Look carefully before you tap!');
  });

  it('uses the singular for one answer', () => {
    expect(render(10, 9)?.textContent).toBe(
      '1 answer was too fast to count. Look carefully before you tap!',
    );
  });

  it('is hidden when no answer was too fast', () => {
    expect(render(8, 8)).toBeNull();
    expect(container.textContent).toBe('');
  });

  it('is translated (nb, fr)', () => {
    expect(render(10, 8, 'nb')?.textContent).toBe(
      '2 svar gikk for fort og telte ikke. Se nøye før du trykker!',
    );
    expect(render(10, 9, 'fr')?.textContent).toContain('1 réponse était trop rapide');
    expect(render(10, 8, 'fr')?.textContent).toContain('2 réponses étaient trop rapides');
  });
});

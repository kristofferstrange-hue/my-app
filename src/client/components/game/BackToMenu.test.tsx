import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '../../i18n';
import { BackToMenu } from '.';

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

function render(inProgress: boolean, lng: 'en' | 'nb' | 'fr' = 'en') {
  const onLeave = vi.fn();
  act(() =>
    root.render(
      <I18nextProvider i18n={createI18n({ lng })}>
        <BackToMenu inProgress={inProgress} onLeave={onLeave} />
      </I18nextProvider>,
    ),
  );
  return { onLeave };
}

const back = () => container.querySelector<HTMLButtonElement>('[data-testid="back-to-menu"]')!;
const dialog = () => container.querySelector<HTMLDialogElement>('dialog');
const button = (name: string) => {
  const found = [...container.querySelectorAll('button')].find((b) => b.textContent === name);
  if (!found) throw new Error(`no button "${name}"`);
  return found;
};

describe('BackToMenu (ENH-0053)', () => {
  it('is a real button named "Back to menu"; the arrow is hidden from screen readers', () => {
    render(false);
    expect(back().tagName).toBe('BUTTON');
    expect(back().getAttribute('type')).toBe('button');
    expect(back().textContent).toBe('Back to menu');
    expect(back().querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('no round in progress: leaves right away, no dialog', () => {
    const { onLeave } = render(false);
    act(() => back().click());
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(dialog()).toBeNull();
  });

  it('round in progress: asks first, with a named and described dialog', () => {
    const { onLeave } = render(true);
    act(() => back().click());
    expect(onLeave).not.toHaveBeenCalled();
    const d = dialog()!;
    expect(d.hasAttribute('open')).toBe(true);
    const title = document.getElementById(d.getAttribute('aria-labelledby')!)!;
    const text = document.getElementById(d.getAttribute('aria-describedby')!)!;
    expect(title.textContent).toBe('Leave this round?');
    expect(text.textContent).toBe(
      'If you go back now, your answers in this round will not be saved.',
    );
    expect([...d.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Keep playing',
      'Yes, back to menu',
    ]);
    // The safe choice has focus.
    expect(document.activeElement).toBe(button('Keep playing'));
  });

  it('"Keep playing" closes the dialog and puts focus back on "Back to menu"', () => {
    const { onLeave } = render(true);
    act(() => back().focus());
    act(() => back().click());
    act(() => button('Keep playing').click());
    expect(dialog()).toBeNull();
    expect(onLeave).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(back());
  });

  it('Escape (the dialog\'s "cancel" event) is "Keep playing"', () => {
    const { onLeave } = render(true);
    act(() => back().focus());
    act(() => back().click());
    const cancel = new Event('cancel', { cancelable: true });
    act(() => {
      dialog()!.dispatchEvent(cancel);
    });
    expect(cancel.defaultPrevented).toBe(true);
    expect(dialog()).toBeNull();
    expect(onLeave).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(back());
  });

  it('"Yes, back to menu" leaves', () => {
    const { onLeave } = render(true);
    act(() => back().click());
    act(() => button('Yes, back to menu').click());
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it('is translated in nb and fr', () => {
    render(true, 'nb');
    expect(back().textContent).toBe('Tilbake til menyen');
    act(() => back().click());
    expect(dialog()!.textContent).toBe(
      'Vil du avslutte runden?Hvis du går tilbake nå, blir ikke svarene i denne runden lagret.' +
        'Spill videreJa, tilbake til menyen',
    );
    act(() => root.unmount());
    root = createRoot(container);
    render(true, 'fr');
    expect(back().textContent).toBe('Retour au menu');
    act(() => back().click());
    expect(dialog()!.querySelector('h2')!.textContent).toBe('Quitter cette manche ?');
    expect(button('Continuer à jouer')).toBeTruthy();
    expect(button('Oui, retour au menu')).toBeTruthy();
  });
});

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TryAgainButton } from './TryAgain';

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

describe('TryAgainButton (ENH-0056)', () => {
  it('takes focus when it appears, keeps the class and calls onClick', () => {
    const onClick = vi.fn();
    act(() =>
      root.render(
        <TryAgainButton className="x-button" onClick={onClick}>
          Try again
        </TryAgainButton>,
      ),
    );
    const button = container.querySelector('button')!;
    expect(document.activeElement).toBe(button);
    expect(button.className).toBe('x-button');
    expect(button.type).toBe('button');
    act(() => button.click());
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('takes focus again each time it is shown again', () => {
    const show = (on: boolean) =>
      act(() =>
        root.render(
          on ? (
            <TryAgainButton className="x-button" onClick={() => {}}>
              Try again
            </TryAgainButton>
          ) : (
            <p>Saving…</p>
          ),
        ),
      );
    show(true);
    (document.activeElement as HTMLElement).blur();
    show(false);
    expect(document.activeElement).toBe(document.body);
    show(true);
    expect(document.activeElement).toBe(container.querySelector('button'));
  });
});

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LevelBadge } from '../components/game';
import { GameMascot } from '../components/mascot';
import { playSound } from './engine';

vi.mock('./engine', () => ({ playSound: vi.fn(), audio: {} }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.mocked(playSound).mockClear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('game sounds through the shared components (ENH-0030)', () => {
  it("Otto's cheer plays the right-answer sound, his help the gentle one", () => {
    act(() => root.render(<GameMascot mood="cheer">Great job!</GameMascot>));
    expect(playSound).toHaveBeenLastCalledWith('right');
    act(() => root.render(<GameMascot mood="help">Almost!</GameMascot>));
    expect(playSound).toHaveBeenLastCalledWith('wrong');
    expect(playSound).toHaveBeenCalledTimes(2);
  });

  it('other moods make no sound', () => {
    act(() => root.render(<GameMascot mood="wave">Hi</GameMascot>));
    expect(playSound).not.toHaveBeenCalled();
  });

  it('a level-up badge cheers; a plain badge is quiet', () => {
    act(() => root.render(<LevelBadge level="Level 2" />));
    expect(playSound).not.toHaveBeenCalled();
    act(() => root.render(<LevelBadge level="Level 3" animate />));
    expect(playSound).toHaveBeenCalledWith('levelUp');
  });
});

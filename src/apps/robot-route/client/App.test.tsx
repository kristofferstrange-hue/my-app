import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '../../../client/i18n';
import { nextTabStop } from '../../../client/components/game/test-helpers';
import type { AppProgress, Locale, SubmitResultResponse } from '../../types';
import { makeRound, seededRng, type Puzzle } from '../logic/puzzles';
import { run } from '../logic/simulate';
import { robotRoute } from '../manifest';
import { robotResult, robotServer, type RobotData } from '../server';
import RobotRouteApp from './App';
import { STEP_MS } from './Board';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SEED = 1_700_000_000_000;
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers({ now: SEED });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const $ = <E extends Element = HTMLElement>(sel: string) => container.querySelector<E>(sel);
const $$ = (sel: string) => [...container.querySelectorAll<HTMLElement>(sel)];
const text = (testId: string) => $(`[data-testid="${testId}"]`)?.textContent ?? null;
const click = (sel: string) =>
  act(() => {
    const el = $<HTMLButtonElement>(sel);
    if (!el || el.disabled) throw new Error(`cannot press ${sel}`);
    el.click();
  });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const pad = (step: string) => `.rr-add[data-step="${step}"]`;
const build = (steps: string) => {
  for (const s of steps) click(pad(s));
};
const list = () =>
  $$('.rr-step')
    .map((b) => b.dataset.step)
    .join('');
const robotAt = () => $('[data-testid="rr-robot"]')!.getAttribute('data-at');
const at = (p: { cell: number; dir: number }) => `${p.cell}:${p.dir}`;

let roundInProgress = vi.fn<(active: boolean) => void>();
const lastRound = () => roundInProgress.mock.calls.at(-1)?.[0];

function reduceMotion() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

function render(locale: Locale, level = 1) {
  roundInProgress = vi.fn<(active: boolean) => void>();
  const start: AppProgress<RobotData> = { ...robotServer.initialProgress(), level };
  const submit = vi.fn(async (body: unknown): Promise<SubmitResultResponse<RobotData>> => {
    const parsed = robotResult.parse(JSON.parse(JSON.stringify(body)));
    const { next, xpAwarded } = robotServer.applyResult(start, parsed, new Date());
    return { progress: next, xpAwarded };
  });
  const i18n = createI18n({ lng: locale, apps: [robotRoute] });
  act(() =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <RobotRouteApp
          locale={locale}
          progress={start}
          submitResult={submit}
          exit={vi.fn()}
          setRoundInProgress={roundInProgress}
        />
      </I18nextProvider>,
    ),
  );
  return { submit, puzzles: makeRound(level, seededRng(SEED)) };
}

/** Builds the working list, presses Go and skips to the end. */
async function solve(p: Puzzle) {
  if (list() !== '') click('.rr-clear');
  build(p.solution.steps);
  if (p.maxTimes > 1) click(`.rr-times:nth-child(${p.solution.times})`);
  await wait(1000);
  click('.rr-go');
  click('.rr-skip');
}

/** Goes with a list that only turns: always "the list ended". */
async function miss() {
  if (list() === '') build('L');
  await wait(1000);
  click('.rr-go');
  click('.rr-skip');
}

/** The first list (3 steps or fewer) that ends as `outcome` on `p`. */
function listFor(p: Puzzle, outcome: 'rock' | 'edge') {
  const lists = ['F', 'L', 'R'].flatMap((a) => [
    a + 'FF',
    a + 'FFF',
    a + 'FFFF',
    `${a}${a}FFFF`,
    `F${a}FFFF`,
  ]);
  return lists.find((steps) => run(p, { steps, times: 1 }).outcome === outcome);
}

describe('RobotRouteApp: build, run, watch', () => {
  it('the robot follows the list step by step; the step being done is marked', async () => {
    const { puzzles } = render('en');
    const p = puzzles[0]!;
    const { steps } = p.solution;
    const { path } = run(p, p.solution);
    expect(text('rr-progress')).toBe('Puzzle 1 of 5');
    expect($<HTMLButtonElement>('.rr-go')!.disabled).toBe(true);
    build(steps);
    expect(list()).toBe(steps);
    expect(text('rr-count')).toBe(`${steps.length} of 8 steps`);
    click('.rr-go');
    expect(robotAt()).toBe(at(p.start));
    for (let i = 1; i <= steps.length; i++) {
      await wait(STEP_MS);
      expect(robotAt()).toBe(at(path[i]!));
      const now = $$('.rr-step').findIndex((b) => b.getAttribute('aria-current') === 'step');
      expect(now).toBe(i - 1);
      expect(text('rr-feedback')).toBeNull();
    }
    await wait(STEP_MS);
    expect(text('rr-feedback')).toContain('The robot reached the flag!');
    expect(text('rr-points')).toBe('+2 route points');
    expect($('[data-testid="game-mascot"]')!.dataset.mood).toBe('cheer');
    expect($('[data-testid="rr-sparkles"]')).not.toBeNull();
    expect(document.activeElement).toBe($('.rr-next'));
  });

  it('a run can be skipped; Skip has the focus while the robot runs', () => {
    const { puzzles } = render('en');
    const p = puzzles[0]!;
    build(p.solution.steps);
    click('.rr-go');
    expect(document.activeElement).toBe($('.rr-skip'));
    click('.rr-skip');
    expect(robotAt()).toBe(at(run(p, p.solution).path.at(-1)!));
    expect(text('rr-feedback')).toContain('The robot reached the flag!');
  });

  it('reduced motion: the end and the numbered trail at once, nothing to skip, no sparkles', () => {
    reduceMotion();
    const { puzzles } = render('en');
    const p = puzzles[0]!;
    build(p.solution.steps);
    click('.rr-go');
    expect($('.rr-skip')).toBeNull();
    expect(text('rr-feedback')).toContain('The robot reached the flag!');
    expect(robotAt()).toBe(at(run(p, p.solution).path.at(-1)!));
    expect($$('[data-testid="rr-mark"]').length).toBeGreaterThan(0);
    expect($('[data-testid="rr-sparkles"]')).toBeNull();
  });

  it('bumping into the edge names the step and marks it', () => {
    const { puzzles } = render('en');
    const steps = listFor(puzzles[0]!, 'edge')!;
    const { step } = run(puzzles[0]!, { steps, times: 1 });
    build(steps);
    click('.rr-go');
    click('.rr-skip');
    expect(text('rr-feedback')).toBe(`The robot bumped into the edge at step ${step}.`);
    expect($$('.rr-step')[step - 1]!.classList.contains('rr-step--stop')).toBe(true);
  });

  it('bumping into a rock (nb)', () => {
    const { puzzles } = render('nb', 3);
    const steps = listFor(puzzles[0]!, 'rock') ?? '';
    expect(steps, 'this seed has a rock near the robot').not.toBe('');
    const { step } = run(puzzles[0]!, { steps, times: 1 });
    build(steps);
    click('.rr-go');
    click('.rr-skip');
    expect(text('rr-feedback')).toBe(`Roboten krasjet i en stein på steg ${step}.`);
  });
});

describe('RobotRouteApp: misses', () => {
  it('a miss keeps the list; the result line has the focus and is not in a live region', async () => {
    const { puzzles } = render('en');
    build('LL');
    click('.rr-go');
    click('.rr-skip');
    expect(list()).toBe('LL');
    expect(text('rr-feedback')).toBe('The list ended before the robot reached the flag.');
    expect(document.activeElement).toBe($('[data-testid="rr-feedback"]'));
    expect($('[data-testid="rr-feedback"]')!.closest('[aria-live]')).toBeNull();
    expect(text('rr-try')).toBe('Try 2 of 3');
    expect($('[data-testid="game-mascot"]')!.dataset.mood).toBe('help');
    // Fixing the list brings the robot back to the start.
    click('.rr-remove');
    expect(robotAt()).toBe(at(puzzles[0]!.start));
    await solve(puzzles[0]!);
    expect(text('rr-points')).toBe('+2 route points');
  });

  it('solved in the third try: one route point', async () => {
    const { puzzles } = render('en');
    await miss();
    await miss();
    await solve(puzzles[0]!);
    expect(text('rr-points')).toBe('+1 route point');
  });

  it('after the third miss: one way that works, then on to the next puzzle', async () => {
    const { puzzles } = render('en');
    for (let i = 0; i < 3; i++) await miss();
    expect(text('rr-way')).toContain('One way that works');
    expect(
      $$('.rr-way__steps li')
        .map((li) => li.dataset.step)
        .join(''),
    ).toBe(puzzles[0]!.solution.steps);
    expect($('.rr-go')).toBeNull();
    expect($('.rr-add')).toBeNull();
    const line = $('[data-testid="rr-feedback"]')!;
    expect(document.activeElement).toBe(line);
    expect(nextTabStop(container, line)).toBe($('.rr-next'));
    expect($('.rr-next')!.textContent).toBe('Got it');
    click('.rr-next');
    expect(text('rr-progress')).toBe('Puzzle 2 of 5');
    expect(list()).toBe('');
    expect(document.activeElement).toBe($('[data-testid="rr-question"]'));
  });
});

describe('RobotRouteApp: editing the list', () => {
  it('select, add after it, remove it, clear', () => {
    render('en');
    build('FFF');
    click('.rr-steps li:nth-child(1) button');
    expect($('.rr-step')!.getAttribute('aria-pressed')).toBe('true');
    expect(text('rr-hint')).toBe('New steps go in after step 1.');
    build('LR');
    expect(list()).toBe('FLRFF');
    expect(text('rr-said')).toBe('Step 3: Turn right. 5 of 8 steps.');
    expect($('.rr-remove')!.textContent).toBe('Remove step 3');
    click('.rr-remove');
    click('.rr-remove');
    click('.rr-remove');
    expect(list()).toBe('FF');
    expect(text('rr-hint')).toBe('New steps go in first.');
    build('R');
    expect(list()).toBe('RFF');
    click('.rr-clear');
    expect(list()).toBe('');
    expect(document.activeElement).toBe($(pad('F')));
  });

  it('with nothing selected Remove takes the last step', () => {
    render('en');
    build('FL');
    expect($('.rr-remove')!.textContent).toBe('Remove last step');
    click('.rr-remove');
    expect(list()).toBe('F');
  });

  it('a full list locks the add buttons and moves the focus to Go', () => {
    render('en');
    build('LLLLLLLL');
    expect($$('.rr-add').every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
    expect(text('rr-hint')).toBe('The list is full.');
    expect(document.activeElement).toBe($('.rr-go'));
  });

  it('each step button says its number and name (fr)', () => {
    render('fr');
    build('FL');
    expect($$('.rr-step').map((b) => b.getAttribute('aria-label'))).toEqual([
      'Étape 1\u00a0: Avance',
      'Étape 2\u00a0: Tourne à gauche',
    ]);
  });
});

describe('RobotRouteApp: repeat', () => {
  it.each([1, 2, 3])('level %i does not show it', (level) => {
    render('en', level);
    expect($('.rr-times')).toBeNull();
  });

  it.each([
    [4, 4],
    [5, 5],
  ])('level %i: up to %i times', async (level, most) => {
    const { puzzles } = render('en', level);
    expect($$('.rr-times').map((b) => b.getAttribute('aria-label'))).toEqual(
      Array.from({ length: most }, (_, i) => `Do the list ${i + 1} time${i === 0 ? '' : 's'}`),
    );
    expect(text('rr-times')).toBe('Do the list 1 time');
    const p = puzzles[0]!;
    build(p.solution.steps);
    click(`.rr-times:nth-child(${p.solution.times})`);
    expect(text('rr-times')).toBe(`Do the list ${p.solution.times} times`);
    click('.rr-go');
    for (let i = 0; i <= p.solution.steps.length; i++) await wait(STEP_MS);
    expect(text('rr-lap')).toBe(`Time 2 of ${p.solution.times}`);
    click('.rr-skip');
    expect(text('rr-feedback')).toContain('The robot reached the flag!');
  });

  it('a bump says which time through the list', () => {
    const { puzzles } = render('en', 4);
    const p = puzzles[0]!;
    // "F" up to 4 times always bumps on a 5 x 5 grid from some direction; find one that does late.
    const lists = ['F', 'LF', 'RF', 'LLF', 'FF', 'FL', 'FR'];
    const steps = lists.find((s) => {
      const r = run(p, { steps: s, times: 4 });
      return (r.outcome === 'edge' || r.outcome === 'rock') && r.step > s.length;
    })!;
    const r = run(p, { steps, times: 4 });
    build(steps);
    click('.rr-times:nth-child(4)');
    click('.rr-go');
    click('.rr-skip');
    const lap = Math.ceil(r.step / steps.length);
    expect(text('rr-feedback')).toContain(`time ${lap} through the list.`);
  });
});

describe('RobotRouteApp: the grid in words', () => {
  it('size, robot, flag and rocks', () => {
    const { puzzles } = render('en', 2);
    const p = puzzles[0]!;
    const cell = (c: number) => `row ${Math.floor(c / 4) + 1}, column ${(c % 4) + 1}`;
    const dir = ['up', 'right', 'down', 'left'][p.start.dir];
    expect(text('rr-description')).toBe(
      `A grid with 4 rows and 4 columns. The robot is in ${cell(p.start.cell)} and faces ${dir}. ` +
        `The flag is in ${cell(p.goal)}. Rocks: ${p.rocks.map(cell).join('; ')}.`,
    );
  });
});

describe('RobotRouteApp: a whole round', () => {
  it('sends level, numbers, lists and times only; shows puzzles solved and route points', async () => {
    const { submit, puzzles } = render('en');
    expect(lastRound()).toBe(false);
    for (let i = 0; i < 3; i++) await miss();
    expect(lastRound()).toBe(true);
    click('.rr-next');
    for (const [i, p] of puzzles.slice(1).entries()) {
      await solve(p);
      expect(text('game-streak')).toBe(i === 0 ? null : `${i + 1} in a row!`);
      click('.rr-next');
    }
    await wait(0);
    const body = submit.mock.calls[0]![0] as { puzzles: Record<string, unknown>[] };
    expect(Object.keys(body).sort()).toEqual(['level', 'puzzles']);
    expect(Object.keys(body.puzzles[0]!).sort()).toEqual(['ms', 'n', 'tries']);
    expect($('.rr-result__title')!.textContent).toBe('You solved 4 of 5');
    expect(text('rr-result-points')).toBe('8 of 10 route points');
    expect(document.activeElement).toBe($('.rr-result__title'));
    expect(lastRound()).toBe(false);
    // Play again: a fresh first puzzle.
    click('.rr-actions .rr-button--secondary');
    expect(text('rr-progress')).toBe('Puzzle 1 of 5');
    expect(list()).toBe('');
  });

  it('could not save: only Try again, focused, and it sends the same lists', async () => {
    const { submit, puzzles } = render('en');
    submit.mockRejectedValueOnce(new Error('offline'));
    for (const p of puzzles) {
      await solve(p);
      click('.rr-next');
    }
    await wait(0);
    expect($$('[role="alert"]')).toHaveLength(1);
    expect(lastRound()).toBe(true);
    expect($$('button').map((b) => b.textContent)).toEqual(['Try again']);
    expect(document.activeElement).toBe($('button'));
    click('button');
    await wait(0);
    expect(submit.mock.calls[1]![0]).toEqual(submit.mock.calls[0]![0]);
    expect($('.rr-result__title')!.textContent).toBe('You solved 5 of 5');
  });
});

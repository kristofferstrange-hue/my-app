import { useEffect, useRef, useState } from 'react';
import { playSound } from '../../../client/audio';
import { focusExplanation, StreakCounter, WhyRegion } from '../../../client/components/game';
import {
  GameMascot,
  useMascotReaction,
  usePrefersReducedMotion,
} from '../../../client/components/mascot';
import type { Locale } from '../../types';
import { FULL_POINTS_TRIES, MAX_TRIES, type Puzzle } from '../logic/puzzles';
import {
  placeInList,
  run as runProgram,
  type Program,
  type Run,
  type Step,
} from '../logic/simulate';
import type { RobotPuzzleResult } from '../server';
import { Board, STEP_MS } from './Board';
import { StepIcon } from './StepIcon';
import { describeGrid, plural, stepName, type T } from './text';

const STEPS: readonly Step[] = ['F', 'L', 'R'];
const MAX_MS = 600_000;

/**
 * - `build`: no try yet; `running`: the robot moves; `missed`: a miss with tries left (the list
 *   can be changed); `solved`; `failed`: the third miss, one way that works is shown.
 */
type Stage = 'build' | 'running' | 'missed' | 'solved' | 'failed';

interface Attempt {
  program: Program;
  run: Run;
}

const stageAfter = (run: Run, tries: number): Stage => {
  if (run.outcome === 'goal') return 'solved';
  return tries >= MAX_TRIES ? 'failed' : 'missed';
};

/** "The robot bumped into a rock at step 4." (with the time through the list when it repeats) */
function outcomeLine(t: T, { run, program }: Attempt): string {
  const { outcome } = run;
  if (outcome === 'goal' || outcome === 'end') return t(`outcome.${outcome}`);
  const { step, lap } = placeInList(run.step, program.steps.length);
  return program.times > 1
    ? t(`outcome.${outcome}Lap`, { step, lap })
    : t(`outcome.${outcome}`, { step });
}

export interface PuzzleViewProps {
  puzzle: Puzzle;
  /** 0-based place in the round. */
  index: number;
  isLast: boolean;
  /** Puzzles solved in a row (in the first two tries) before this one. */
  streak: number;
  t: T;
  locale: Locale;
  /** The first Go: from now on leaving would lose something. */
  onFirstTry: () => void;
  onNext: (result: RobotPuzzleResult) => void;
}

/**
 * One puzzle: the grid, the list of steps and up to 3 tries. Mount it with a new `key` for each
 * puzzle, so nothing is carried over.
 */
export function PuzzleView({
  puzzle,
  index,
  isLast,
  streak,
  t,
  locale,
  onFirstTry,
  onNext,
}: PuzzleViewProps) {
  const reduced = usePrefersReducedMotion();
  const { maxSteps, maxTimes } = puzzle;
  const [stage, setStage] = useState<Stage>('build');
  const [steps, setSteps] = useState('');
  const [times, setTimes] = useState(1);
  /** The step new ones go after; -1 = before the first; null = at the end. */
  const [selected, setSelected] = useState<number | null>(null);
  const [tries, setTries] = useState<Program[]>([]);
  const [ms, setMs] = useState(0);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  /** How many steps of the attempt the robot has done. */
  const [frame, setFrame] = useState(0);
  /** The list was changed after the last run: the robot is back at the start. */
  const [edited, setEdited] = useState(false);
  /** What the last change to the list was, for screen readers only. */
  const [said, setSaid] = useState('');

  const shownAt = useRef(0);
  const questionRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLParagraphElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const padRef = useRef<HTMLButtonElement>(null);
  const goRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    shownAt.current = Date.now();
    // The first puzzle leaves focus where it was, as in the other games.
    if (index > 0) questionRef.current?.focus();
  }, [index]);

  useEffect(() => {
    if (stage === 'running') {
      // Go is locked now: Skip takes the focus, and the grid comes into view (small phones).
      skipRef.current?.focus({ preventScroll: true });
      const box = questionRef.current?.getBoundingClientRect();
      if (box && (box.top < 0 || box.bottom > window.innerHeight)) {
        // Optional call: jsdom (unit tests) has no scrollIntoView.
        questionRef.current?.scrollIntoView?.({ block: 'start' });
      }
    } else if (stage === 'solved') {
      nextRef.current?.focus();
    } else if (stage !== 'build' && lineRef.current) {
      focusExplanation(lineRef.current, questionRef.current);
    }
  }, [stage]);

  const total = attempt?.run.step ?? 0;
  const triesUsed = tries.length;
  useEffect(() => {
    if (stage !== 'running' || !attempt) return;
    const timer = setTimeout(() => {
      if (frame < total) {
        playSound('click');
        setFrame(frame + 1);
      } else {
        setStage(stageAfter(attempt.run, triesUsed));
      }
    }, STEP_MS);
    return () => clearTimeout(timer);
  }, [stage, attempt, frame, total, triesUsed]);

  const otto = useMascotReaction(true, index);

  const canEdit = stage === 'build' || stage === 'missed';
  const isOver = stage === 'solved' || stage === 'failed';
  const isFull = steps.length >= maxSteps;

  function change(next: string, at: number | null, name?: string) {
    setSteps(next);
    setSelected(next === '' ? null : at);
    setEdited(true);
    const count = t('list.count', { n: next.length, max: maxSteps });
    setSaid(name ? `${name}. ${count}.` : `${count}.`);
  }

  function add(step: Step) {
    if (!canEdit || isFull) return;
    const at = selected === null ? steps.length : selected + 1;
    change(
      steps.slice(0, at) + step + steps.slice(at),
      selected === null ? null : at,
      stepName(t, at + 1, step),
    );
    // The add buttons lock when the list is full: keep the keyboard somewhere useful.
    if (steps.length + 1 >= maxSteps) goRef.current?.focus();
  }

  const picked = selected !== null && selected >= 0 ? selected : null;
  function remove() {
    const at = picked ?? steps.length - 1;
    change(steps.slice(0, at) + steps.slice(at + 1), picked === null ? selected : picked - 1);
    if (steps.length === 1) padRef.current?.focus();
  }

  function clear() {
    change('', null);
    padRef.current?.focus();
  }

  function go() {
    if (!canEdit || steps === '') return;
    const program = { steps, times };
    const result = runProgram(puzzle, program);
    if (triesUsed === 0) onFirstTry();
    setMs(Math.min(MAX_MS, Math.max(0, Math.round(Date.now() - shownAt.current))));
    setTries((all) => [...all, program]);
    setAttempt({ program, run: result });
    setEdited(false);
    setSelected(null);
    setSaid('');
    // Reduced motion: nothing glides, the end and the numbered trail show at once.
    setFrame(reduced ? result.step : 0);
    setStage(reduced ? stageAfter(result, triesUsed + 1) : 'running');
  }

  function skip() {
    if (!attempt) return;
    setFrame(total);
    setStage(stageAfter(attempt.run, triesUsed));
  }

  const next = () => onNext({ n: puzzle.n, tries, ms });

  const last = attempt?.run ?? null;
  const bumped = last !== null && (last.outcome === 'rock' || last.outcome === 'edge');
  const atStart = last === null || edited;
  const pose = atStart ? puzzle.start : last.path[frame]!;
  /** The step to mark in the list: the one being done, or the one the robot stopped at. */
  const marked =
    attempt && !edited && frame > 0 ? placeInList(frame, attempt.program.steps.length) : null;
  const inFull = stage === 'solved' && triesUsed <= FULL_POINTS_TRIES;
  const inARow = inFull ? streak + 1 : 0;

  let hint = 'tap';
  if (steps === '') hint = 'empty';
  else if (isFull) hint = 'full';
  else if (picked !== null) hint = 'after';
  else if (selected === -1) hint = 'first';

  return (
    <>
      <div
        className="rr-question"
        ref={questionRef}
        tabIndex={-1}
        data-testid="rr-question"
        data-n={puzzle.n}
      >
        <p className="rr-prompt">{t(maxTimes > 1 ? 'prompt.repeat' : 'prompt.plain')}</p>
        <p className="game-sr-only" data-testid="rr-description">
          {describeGrid(t, puzzle)}
        </p>
        <Board
          grid={puzzle}
          pose={pose}
          trail={
            attempt
              ? { run: attempt.run, upTo: frame, length: attempt.program.steps.length }
              : undefined
          }
          running={stage === 'running'}
          bump={bumped && stage === 'running' && frame === total}
          solved={stage === 'solved'}
        />
      </div>

      {stage === 'running' && attempt ? (
        <div className="rr-running">
          {attempt.program.times > 1 ? (
            <p className="rr-lap" data-testid="rr-lap">
              {t('lap', { n: marked?.lap ?? 1, total: attempt.program.times })}
            </p>
          ) : null}
          <button
            type="button"
            className="rr-button rr-button--secondary rr-skip"
            ref={skipRef}
            onClick={skip}
          >
            {t('skip')}
          </button>
        </div>
      ) : null}

      {/* Said once: a solved puzzle through this live region (focus goes to Next), a miss by
          moving the focus to its line, which is therefore not in a live region. */}
      <div className="rr-feedback-slot" role="status" aria-live="polite">
        {stage === 'solved' && attempt ? (
          <>
            <p className="rr-feedback rr-feedback--right" data-testid="rr-feedback">
              <ResultIcon right />
              <span>{outcomeLine(t, attempt)}</span>
              <span className="rr-points" data-testid="rr-points">
                {plural(t, locale, 'points', inFull ? 2 : 1)}
              </span>
              {inARow >= 2 ? (
                <StreakCounter count={inARow} label={t('streak', { n: inARow })} />
              ) : null}
            </p>
            <GameMascot mood={otto.mood}>{otto.line}</GameMascot>
          </>
        ) : null}
      </div>
      {(stage === 'missed' || stage === 'failed') && attempt && last ? (
        <div className="rr-feedback-slot">
          <p
            className="rr-feedback rr-feedback--miss"
            data-testid="rr-feedback"
            data-outcome={last.outcome}
            ref={lineRef}
            tabIndex={-1}
          >
            <ResultIcon right={false} />
            <span>{outcomeLine(t, attempt)}</span>
          </p>
          <GameMascot mood="help">
            {t(stage === 'failed' ? 'otto.way' : `otto.${last.outcome}`)}
          </GameMascot>
          {stage === 'failed' ? (
            <WhyRegion label={t('way.title')}>
              <WayThatWorks puzzle={puzzle} t={t} locale={locale} />
            </WhyRegion>
          ) : null}
        </div>
      ) : null}
      {isOver ? (
        <button
          type="button"
          className={`rr-button rr-next${stage === 'failed' ? ' game-got-it' : ''}`}
          ref={nextRef}
          onClick={next}
        >
          {stage === 'failed' ? t('gotIt') : t(isLast ? 'finish' : 'next')}
        </button>
      ) : null}

      {isOver ? null : (
        <div className="rr-pad" role="group" aria-label={t('pad')}>
          {STEPS.map((step, i) => (
            <button
              key={step}
              type="button"
              className="rr-add"
              data-step={step}
              ref={i === 0 ? padRef : undefined}
              disabled={!canEdit || isFull}
              onClick={() => add(step)}
            >
              <StepIcon step={step} />
              <span>{t(`step.${step}`)}</span>
            </button>
          ))}
        </div>
      )}

      <div className="rr-program">
        <div className="rr-program__head">
          <h2 className="rr-program__title">{t('list.title')}</h2>
          <span data-testid="rr-count">{t('list.count', { n: steps.length, max: maxSteps })}</span>
        </div>
        {isOver ? null : (
          <p className="rr-hint" data-testid="rr-hint">
            {t(`list.${hint}`, { n: (picked ?? 0) + 1 })}
          </p>
        )}
        {steps === '' ? null : (
          <ol className="rr-steps" aria-label={t('list.title')}>
            {([...steps] as Step[]).map((step, i) => {
              const here = marked?.step === i + 1;
              let state = '';
              if (here) state = stage === 'running' ? 'now' : stage === 'solved' ? 'goal' : 'stop';
              return (
                <li key={i}>
                  <button
                    type="button"
                    className={`rr-step${state ? ` rr-step--${state}` : ''}`}
                    aria-label={stepName(t, i + 1, step)}
                    aria-pressed={picked === i}
                    aria-current={here ? 'step' : undefined}
                    data-step={step}
                    disabled={!canEdit}
                    onClick={() => setSelected(picked === i ? null : i)}
                  >
                    <span aria-hidden="true">{i + 1}</span>
                    <StepIcon step={step} />
                  </button>
                </li>
              );
            })}
          </ol>
        )}
        {maxTimes > 1 ? (
          <div className="rr-repeat">
            <p className="rr-repeat__label" data-testid="rr-times">
              {plural(t, locale, 'repeat', times)}
            </p>
            {isOver ? null : (
              <div className="rr-repeat__buttons">
                {Array.from({ length: maxTimes }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="rr-times"
                    aria-label={plural(t, locale, 'repeat', n)}
                    aria-pressed={times === n}
                    disabled={!canEdit}
                    onClick={() => {
                      setTimes(n);
                      setEdited(true);
                    }}
                  >
                    {n}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : null}
        {isOver ? null : (
          <div className="rr-edit">
            <button
              type="button"
              className="rr-button rr-button--secondary rr-remove"
              disabled={!canEdit || steps === ''}
              onClick={remove}
            >
              {picked === null ? t('list.removeLast') : t('list.remove', { n: picked + 1 })}
            </button>
            <button
              type="button"
              className="rr-button rr-button--secondary rr-clear"
              disabled={!canEdit || steps === ''}
              onClick={clear}
            >
              {t('list.clear')}
            </button>
          </div>
        )}
        <p className="game-sr-only" aria-live="polite" data-testid="rr-said">
          {said}
        </p>
      </div>

      {isOver ? null : (
        <div className="rr-go-row">
          <span className="rr-try" data-testid="rr-try">
            {t('try', { n: canEdit ? triesUsed + 1 : triesUsed, max: MAX_TRIES })}
          </span>
          <button
            type="button"
            className="rr-button rr-go"
            ref={goRef}
            disabled={!canEdit || steps === ''}
            onClick={go}
          >
            {t('go')}
          </button>
        </div>
      )}
    </>
  );
}

/** After the third miss: a working list and its numbered trail on a second, still grid. */
function WayThatWorks({ puzzle, t, locale }: { puzzle: Puzzle; t: T; locale: Locale }) {
  const { steps, times } = puzzle.solution;
  const run = runProgram(puzzle, puzzle.solution);
  return (
    <div className="rr-way" data-testid="rr-way">
      <p className="rr-way__title">{t('way.title')}</p>
      <Board
        grid={puzzle}
        pose={puzzle.start}
        trail={{ run, upTo: run.step, length: steps.length }}
      />
      <p className="rr-way__line">{t('way.plain')}</p>
      <ol className="rr-way__steps">
        {([...steps] as Step[]).map((step, i) => (
          <li key={i} data-step={step}>
            <span className="rr-way__n" aria-hidden="true">
              {i + 1}
            </span>
            <StepIcon step={step} />
            <span>{t(`step.${step}`)}</span>
          </li>
        ))}
      </ol>
      {times > 1 ? (
        <p className="rr-way__line rr-way__times" data-testid="rr-way-times" data-times={times}>
          {plural(t, locale, 'repeat', times)}
        </p>
      ) : null}
    </div>
  );
}

/** A check (right) or a bump mark. Decorative: the text next to it says the same. */
function ResultIcon({ right }: { right: boolean }) {
  return (
    <svg className="rr-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="11" fill={right ? '#15803d' : '#b45309'} />
      <path
        d={right ? 'M6.5 12.5l3.5 3.5 7.5-8' : 'M12 6.5v7M12 17.2v.3'}
        fill="none"
        stroke="#fff"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

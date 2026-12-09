import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  LevelBadge,
  StarRating,
  StreakCounter,
  TooFastNote,
} from '../../../client/components/game';
import {
  GameMascot,
  Mascot,
  useMascotReaction,
  type MascotMood,
} from '../../../client/components/mascot';
import { nextGoal, type LevelNote, type NextGoal } from '../../../shared/game/levels';
import { currentRun, MAX_STARS, STREAK_FROM } from '../../../shared/game/scoring';
import type { AppComponentProps, AppProgress } from '../../types';
import { explain, type Explanation } from '../logic/explain';
import {
  clampPatternLevel,
  makeRound,
  MAX_LEVEL,
  nextOf,
  patternKey,
  ROUND_LENGTH,
  seededRng,
  SHAPES,
  termsOf,
  type Pattern,
  type Question,
} from '../logic/patterns';
import { isRight, type PatternAnswer, type PatternData, type PatternResult } from '../server';
import './pattern-hunt.css';

type T = (key: string, options?: Record<string, unknown>) => string;

/** On the result screen Otto cheers from this many right answers; below it he helps. */
export const ROUND_CHEER_FROM = 8;

type Phase =
  | { name: 'play' }
  | { name: 'saving' }
  | { name: 'error' }
  | {
      name: 'done';
      correct: number;
      xpAwarded: number;
      progress: AppProgress<PatternData>;
    };

const MAX_MS = 600_000;
const elapsedSince = (start: number) =>
  Math.min(MAX_MS, Math.max(0, Math.round(Date.now() - start)));

const newRound = (progress: AppProgress<PatternData>, seed = Date.now()): Question[] =>
  makeRound(clampPatternLevel(progress.level), seededRng(seed));

const shapeName = (tt: T, index: number) => tt(`shape.${SHAPES[index] ?? 'circle'}`);

/** What a term (or an answer) is called: the number, or the shape's name. */
const termText = (tt: T, q: Pattern, value: number) =>
  q.kind === 'shape' ? shapeName(tt, value) : String(value);

function levelLine(tt: T, note: LevelNote | null | undefined, level: number): string | null {
  switch (note) {
    case 'up':
      return tt('result.levelUp', { level });
    case 'oneMore':
      return tt('result.oneMore', { level: level + 1 });
    case 'top':
      return tt('result.top');
    case 'down':
      return tt('result.down', { what: tt(`levelName.${level}`), level });
    case 'floor':
      return tt('result.floor');
    case 'stay':
      return tt('result.stay', { level });
    default:
      return null;
  }
}

function goalLine(tt: T, goal: NextGoal): string {
  if (goal.kind === 'top') return tt('goal.top');
  return tt(`goal.${goal.kind}`, { level: goal.level, good: goal.good });
}

const SHAPE_PATHS: Record<(typeof SHAPES)[number], string> = {
  circle: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z',
  square: 'M4 4h16v16H4z',
  triangle: 'M12 3l10 18H2z',
  star: 'M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9.2l7.1-.6z',
};

/**
 * One of the 4 shapes, inline SVG in one colour (no external assets). With `label` it is an
 * image with that accessible name ("triangle"); without, decorative.
 */
export function Shape({ index, label }: { index: number; label?: string }) {
  const name = SHAPES[index] ?? 'circle';
  return (
    <svg
      className="ph-shape"
      viewBox="0 0 24 24"
      data-shape={name}
      focusable="false"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <path d={SHAPE_PATHS[name]} fill="currentColor" />
    </svg>
  );
}

/** A number term, or a shape with its name for screen readers. */
function Term({ q, value, tt }: { q: Pattern; value: number; tt: T }) {
  if (q.kind === 'shape') return <Shape index={value} label={shapeName(tt, value)} />;
  return <span>{value}</span>;
}

/**
 * "How to think" after a wrong answer: the jumps under the gaps, the rule and the equation, or
 * for shapes the repeating block boxed.
 */
export function PatternExplanation({
  question,
  chosen,
  t,
}: {
  question: Pattern;
  chosen: number;
  t: T;
}) {
  const why: Explanation = explain(question, chosen);
  return (
    <div className="ph-why" data-testid="ph-why">
      <p className="ph-why__title">{t('why.title')}</p>
      {why.type === 'numbers' ? (
        <>
          <ol className="ph-jumps" aria-label={t('why.jumps')} dir="ltr" data-testid="ph-jumps">
            {why.terms.map((term, i) => {
              const last = i === why.terms.length - 1;
              return (
                <li key={i} className={`ph-jumps__item${last ? ' ph-jumps__item--answer' : ''}`}>
                  <span className="ph-jumps__term">{term}</span>
                  {last ? null : (
                    <span
                      className={`ph-jumps__jump${
                        i === why.jumps.length - 1 ? ' ph-jumps__jump--missing' : ''
                      }`}
                      data-testid="ph-jump"
                    >
                      {why.jumps[i]}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="ph-why__rule" data-testid="ph-rule">
            {t(`rule.${why.rule.key}`, why.rule.params)}
          </p>
          <p className="ph-why__eq" data-testid="ph-eq" dir="ltr">
            {why.eq}
          </p>
          {why.mistake ? (
            <p className="ph-why__mistake" data-testid="ph-mistake">
              {t(`mistake.${why.mistake.key}`, why.mistake.params)}
            </p>
          ) : null}
        </>
      ) : (
        <>
          <ol className="ph-blocks" aria-label={t('why.blocks')} data-testid="ph-blocks">
            {why.blocks.map((block, b) => (
              <li key={b} className="ph-block" data-testid="ph-block">
                {block.map((shape, i) => {
                  const answer = b === why.blocks.length - 1 && i === block.length - 1;
                  return (
                    <span key={i} className={answer ? 'ph-block__answer' : undefined}>
                      <Shape index={shape} label={shapeName(t, shape)} />
                    </span>
                  );
                })}
              </li>
            ))}
          </ol>
          <p className="ph-why__rule" data-testid="ph-rule">
            {t(`rule.${why.rule.key}`, why.rule.params)}
          </p>
        </>
      )}
    </div>
  );
}

/**
 * "Pattern hunt" (ENH-0046): a round of 10 sequences such as "4, 7, 10, 13, 16, ?" (or shapes)
 * with 4 big answer buttons. After an answer the right button is marked green with a check and
 * a wrong pick red with a cross, plus a text line. After a wrong pick "How to think" shows the
 * jumps and the rule; Otto cheers or helps. The round goes to the server, which decides XP,
 * stars and the level.
 */
export default function PatternHuntApp({
  locale,
  progress,
  submitResult,
  exit,
  setRoundInProgress,
}: AppComponentProps<PatternData>) {
  const { t } = useTranslation('app.pattern-hunt' as never);
  const tt = t as unknown as T;
  const { t: tm } = useTranslation('mascot');

  const [current, setCurrent] = useState(progress);
  const [questions, setQuestions] = useState(() => newRound(progress));
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<PatternAnswer[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: 'play' });
  const shownAt = useRef(0);
  const questionRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  const question = questions[index]!;
  const level = clampPatternLevel(current.level);
  const isLast = index === questions.length - 1;
  const answer = nextOf(question);
  const wasRight = picked !== null && picked === answer;
  const otto = useMascotReaction(wasRight, index);

  useEffect(() => {
    if (picked !== null) nextRef.current?.focus({ preventScroll: !wasRight });
  }, [picked, wasRight]);
  useEffect(() => {
    shownAt.current = Date.now();
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    questionRef.current?.focus();
  }, [index, questions]);
  useEffect(() => {
    if (phase.name === 'done') resultRef.current?.focus();
  }, [phase.name]);
  // ENH-0053: the host's "Back to menu" asks first while answers would be lost.
  useEffect(() => {
    setRoundInProgress(answers.length > 0 && (phase.name === 'play' || phase.name === 'error'));
  }, [answers.length, phase.name, setRoundInProgress]);

  function choose(option: number) {
    if (picked !== null) return;
    const { kind, a, b, c } = question;
    setPicked(option);
    setAnswers((all) => [
      ...all,
      {
        kind,
        a,
        b,
        ...(c === undefined ? {} : { c }),
        chosen: option,
        ms: elapsedSince(shownAt.current),
      },
    ]);
  }

  async function send(all: PatternAnswer[]) {
    setPhase({ name: 'saving' });
    try {
      const res = await submitResult({ answers: all } satisfies PatternResult);
      setPhase({
        name: 'done',
        correct: all.filter(isRight).length,
        xpAwarded: res.xpAwarded,
        progress: res.progress,
      });
      setCurrent(res.progress);
    } catch {
      setPhase({ name: 'error' });
    }
  }

  function next() {
    if (isLast) {
      void send(answers);
      return;
    }
    setPicked(null);
    setIndex((i) => i + 1);
  }

  function playAgain() {
    setQuestions(newRound(current));
    setIndex(0);
    setAnswers([]);
    setPicked(null);
    setPhase({ name: 'play' });
  }

  if (phase.name === 'saving') {
    return (
      <section className="ph" data-testid="pattern-hunt" data-locale={locale}>
        <p aria-busy="true">{tt('result.saving')}</p>
      </section>
    );
  }

  if (phase.name === 'error') {
    return (
      <section className="ph" data-testid="pattern-hunt" data-locale={locale}>
        <p className="error-message" role="alert">
          {tt('result.error')}
        </p>
        <div className="ph-actions">
          <button type="button" className="ph-button" onClick={() => void send(answers)}>
            {tt('result.retry')}
          </button>
          <button type="button" className="ph-button ph-button--secondary" onClick={exit}>
            {tt('result.home')}
          </button>
        </div>
      </section>
    );
  }

  if (phase.name === 'done') {
    const data: Partial<PatternData> = phase.progress.data ?? {};
    const after = clampPatternLevel(phase.progress.level);
    const stars = typeof data.lastStars === 'number' ? data.lastStars : 0;
    const bonus = typeof data.lastBonus === 'number' ? data.lastBonus : 0;
    const line = levelLine(tt, data.lastNote, after);
    const sameAsLevelLine = data.lastNote === 'oneMore' || data.lastNote === 'top';
    const mood: MascotMood = phase.correct >= ROUND_CHEER_FROM && stars !== 0 ? 'cheer' : 'help';
    const ottoLine =
      stars === 0
        ? tt('result.tryAgain')
        : tm(mood === 'cheer' ? 'game.roundCheer' : 'game.roundHelp');
    return (
      <section className="ph ph-result" data-testid="pattern-hunt" data-locale={locale}>
        <div className="ph-result__head">
          <div className="ph-result__mascot">
            <Mascot mood={mood} size="m" />
          </div>
          <div className="ph-result__intro">
            <h2 className="ph-result__title" ref={resultRef} tabIndex={-1}>
              {tt('result.title', { correct: phase.correct, total: ROUND_LENGTH })}
            </h2>
            <p className="ph-result__otto" data-testid="ph-otto-line" data-mood={mood}>
              {ottoLine}
            </p>
          </div>
        </div>
        <TooFastNote correct={data.last ?? 0} counted={data.lastCounted ?? data.last ?? 0} />
        <StarRating
          stars={stars}
          max={MAX_STARS}
          label={tt('result.stars', { n: stars, max: MAX_STARS })}
        />
        <p className="ph-result__xp" data-testid="ph-xp">
          {bonus > 0
            ? tt('result.xpBonus', { xp: phase.xpAwarded, bonus })
            : tt('result.xp', { xp: phase.xpAwarded })}
        </p>
        <LevelBadge
          level={tt('level', { level: after })}
          xp={tt('result.totalXp', { xp: phase.progress.xp })}
          animate={data.lastNote === 'up'}
        />
        {line ? (
          <p className="ph-result__level" data-testid="ph-level-line">
            {line}
          </p>
        ) : null}
        {sameAsLevelLine ? null : (
          <p className="ph-result__goal" data-testid="ph-goal">
            {goalLine(tt, nextGoal(after, data.goodRounds ?? 0, MAX_LEVEL))}
          </p>
        )}
        <div className="ph-actions">
          <button type="button" className="ph-button" onClick={exit}>
            {tt('result.home')}
          </button>
          <button type="button" className="ph-button ph-button--secondary" onClick={playAgain}>
            {tt('result.again')}
          </button>
        </div>
      </section>
    );
  }

  const run =
    picked !== null ? currentRun(answers.map((a) => ({ right: isRight(a), ms: a.ms }))) : 0;
  const showStreak = wasRight && run >= STREAK_FROM;
  const showWhy = picked !== null && !wasRight;
  const isShape = question.kind === 'shape';
  const ottoLine = wasRight ? otto.line : tt(isShape ? 'otto.repeat' : 'otto.jumps');
  let nextLabel = tt(isLast ? 'finish' : 'next');
  if (showWhy) nextLabel = tt('why.gotIt');

  return (
    <section className="ph" data-testid="pattern-hunt" data-locale={locale}>
      <div className="ph-meta">
        <span className="ph-badge">{tt('level', { level })}</span>
        <span data-testid="ph-progress">
          {tt('progress', { n: index + 1, total: questions.length })}
        </span>
      </div>
      <div className="ph-question" ref={questionRef} tabIndex={-1}>
        <p className="ph-question__prompt">{tt('question')}</p>
        <ol
          className={`ph-seq${isShape ? ' ph-seq--shapes' : ''}`}
          aria-label={tt('say.sequence')}
          dir="ltr"
          data-testid="ph-seq"
          data-question={patternKey(question)}
        >
          {termsOf(question).map((term, i) => (
            <li key={i} className="ph-seq__term">
              <Term q={question} value={term} tt={tt} />
            </li>
          ))}
          <li className="ph-seq__term ph-blank" data-testid="ph-blank">
            {picked !== null ? (
              <Term q={question} value={answer} tt={tt} />
            ) : (
              <>
                <span className="ph-sr-only">{tt('say.next')}</span>
                <span aria-hidden="true">?</span>
              </>
            )}
          </li>
        </ol>
      </div>
      <div className="ph-feedback-slot" role="status" aria-live="polite">
        {picked !== null ? (
          <p
            className={`ph-feedback ph-feedback--${wasRight ? 'right' : 'wrong'}`}
            data-testid="ph-feedback"
          >
            <FeedbackIcon right={wasRight} />
            <span>
              {wasRight
                ? tt('feedback.right')
                : `${tt('feedback.wrong')} ${tt('feedback.answer', {
                    answer: termText(tt, question, answer),
                  })}`}
            </span>
            {showStreak ? <StreakCounter count={run} label={tt('streak', { n: run })} /> : null}
          </p>
        ) : null}
        {picked !== null ? <GameMascot mood={otto.mood}>{ottoLine}</GameMascot> : null}
        {showWhy ? <PatternExplanation question={question} chosen={picked} t={tt} /> : null}
      </div>
      <div
        className={`ph-options${!isShape && Math.max(...question.options) >= 100 ? ' ph-options--long' : ''}`}
        role="group"
        aria-label={tt('options')}
      >
        {question.options.map((option) => {
          let state = '';
          if (picked !== null && option === answer) state = 'right';
          else if (option === picked) state = 'wrong';
          return (
            <button
              key={option}
              type="button"
              className={`ph-option${state ? ` ph-option--${state}` : ''}`}
              data-state={state || undefined}
              data-value={option}
              disabled={picked !== null}
              onClick={() => choose(option)}
            >
              {state ? <FeedbackIcon right={state === 'right'} /> : null}
              {isShape ? (
                <>
                  <Shape index={option} />
                  <span className="ph-sr-only">{shapeName(tt, option)}</span>
                </>
              ) : (
                <span>{option}</span>
              )}
            </button>
          );
        })}
      </div>
      {picked !== null ? (
        <button
          type="button"
          className={`ph-button ph-next${showWhy ? ' ph-next--got-it' : ''}`}
          ref={nextRef}
          onClick={next}
        >
          {nextLabel}
        </button>
      ) : null}
    </section>
  );
}

/** A check (right) or a cross (wrong). Decorative: the text next to it says the same. */
function FeedbackIcon({ right }: { right: boolean }) {
  return (
    <svg className="ph-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="11" fill={right ? '#15803d' : '#b91c1c'} />
      <path
        d={right ? 'M6.5 12.5l3.5 3.5 7.5-8' : 'M8 8l8 8M16 8l-8 8'}
        fill="none"
        stroke="#fff"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

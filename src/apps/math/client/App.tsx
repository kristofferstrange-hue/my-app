import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  LevelBadge,
  StarRating,
  StreakCounter,
  TooFastNote,
  useAnswerFocus,
  WhyRegion,
  TryAgainButton,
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
import { explain, formatProblem, ottoWrongLine, sign } from '../logic/explain';
import {
  answerOf,
  clampMathLevel,
  makeRound,
  MAX_LEVEL,
  resultOf,
  ROUND_LENGTH,
  seededRng,
  type Problem,
  type Question,
} from '../logic/problems';
import { isRight, type MathAnswer, type MathData, type MathResult } from '../server';
import './math.css';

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
      before: number;
      progress: AppProgress<MathData>;
    };

const MAX_MS = 600_000;
const elapsedSince = (start: number) =>
  Math.min(MAX_MS, Math.max(0, Math.round(Date.now() - start)));

const newRound = (progress: AppProgress<MathData>, seed = Date.now()): Question[] =>
  makeRound(clampMathLevel(progress.level), seededRng(seed));

const SAY_OP = { '+': 'plus', '-': 'minus', x: 'times', ':': 'dividedBy' } as const;

/** "8 plus 5 equals what number": what a screen reader says for the problem. */
function spoken(tt: T, p: Problem): string {
  const blank = tt('say.blank');
  const part = (which: 'a' | 'b' | 'c', n: number) => (p.blank === which ? blank : String(n));
  return [
    part('a', p.a),
    tt(`say.${SAY_OP[p.op]}`),
    part('b', p.b),
    tt('say.equals'),
    part('c', resultOf(p)),
  ].join(' ');
}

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

/** "How to think" after a wrong answer: the "make ten" steps, translated. */
export function MathExplanation({ problem, t }: { problem: Problem; t: T }) {
  return (
    <div className="m-why" data-testid="m-why">
      <p className="m-why__title">{t('why.title')}</p>
      <ol className="m-why__steps">
        {explain(problem).map((step) => (
          <li key={step.key} className="m-why__step">
            <span>{t(`why.${step.key}`, step.params)}</span>
            <span className="m-why__eq" dir="ltr">
              {step.eq}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * "Math" (ENH-0015): a round of 10 problems such as "8 + 5 = ?" with 4 big number buttons.
 * After an answer the right button is marked green with a check and a wrong pick red with a
 * cross, plus a text line. After a wrong pick "How to think" explains it ("make ten"); Otto
 * cheers or helps. The round goes to the server, which decides XP, stars and the level.
 */
export default function MathApp({
  locale,
  progress,
  submitResult,
  exit,
  setRoundInProgress,
}: AppComponentProps<MathData>) {
  const { t } = useTranslation('app.math' as never);
  const tt = t as unknown as T;
  const { t: tm } = useTranslation('mascot');

  const [current, setCurrent] = useState(progress);
  const [questions, setQuestions] = useState(() => newRound(progress));
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<MathAnswer[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: 'play' });
  const shownAt = useRef(0);
  const questionRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const whyRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  const question = questions[index]!;
  const level = clampMathLevel(current.level);
  const isLast = index === questions.length - 1;
  const answer = answerOf(question);
  const wasRight = picked !== null && picked === answer;
  const otto = useMascotReaction(wasRight, index);

  // After an answer: right -> "Next"; wrong -> the explanation, with the question's picture kept
  // in view (BUG-0012); "Got it" is the next Tab stop (BUG-0022).
  useAnswerFocus(picked !== null, wasRight, nextRef, whyRef, questionRef);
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
    const { a, op, b, blank } = question;
    setPicked(option);
    setAnswers((all) => [
      ...all,
      { a, op, b, blank, chosen: option, ms: elapsedSince(shownAt.current) },
    ]);
  }

  async function send(all: MathAnswer[]) {
    setPhase({ name: 'saving' });
    try {
      const res = await submitResult({ answers: all } satisfies MathResult);
      setPhase({
        name: 'done',
        correct: all.filter(isRight).length,
        xpAwarded: res.xpAwarded,
        before: level,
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
      <section className="math" data-testid="math" data-locale={locale}>
        <p aria-busy="true">{tt('result.saving')}</p>
      </section>
    );
  }

  if (phase.name === 'error') {
    return (
      <section className="math" data-testid="math" data-locale={locale}>
        <p className="error-message" role="alert">
          {tt('result.error')}
        </p>
        <div className="m-actions">
          <TryAgainButton className="m-button" onClick={() => void send(answers)}>
            {tt('result.retry')}
          </TryAgainButton>
          {/* ENH-0054: no own "Back to the start page" here. The host's "Back to menu" is the
              only leave button and asks "Leave this round?" (round still in progress). */}
        </div>
      </section>
    );
  }

  if (phase.name === 'done') {
    const data: Partial<MathData> = phase.progress.data ?? {};
    const after = clampMathLevel(phase.progress.level);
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
      <section className="math m-result" data-testid="math" data-locale={locale}>
        <div className="m-result__head">
          <div className="m-result__mascot">
            <Mascot mood={mood} size="m" />
          </div>
          <div className="m-result__intro">
            <h2 className="m-result__title" ref={resultRef} tabIndex={-1}>
              {tt('result.title', { correct: phase.correct, total: ROUND_LENGTH })}
            </h2>
            <p className="m-result__otto" data-testid="m-otto-line" data-mood={mood}>
              {ottoLine}
            </p>
          </div>
        </div>
        {/* ENH-0037: after the title, before the stars. */}
        <TooFastNote correct={data.last ?? 0} counted={data.lastCounted ?? data.last ?? 0} />
        <StarRating
          stars={stars}
          max={MAX_STARS}
          label={tt('result.stars', { n: stars, max: MAX_STARS })}
        />
        <p className="m-result__xp" data-testid="m-xp">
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
          <p className="m-result__level" data-testid="m-level-line">
            {line}
          </p>
        ) : null}
        {sameAsLevelLine ? null : (
          <p className="m-result__goal" data-testid="m-goal">
            {goalLine(tt, nextGoal(after, data.goodRounds ?? 0, MAX_LEVEL))}
          </p>
        )}
        <div className="m-actions">
          <button type="button" className="m-button" onClick={exit}>
            {tt('result.home')}
          </button>
          <button type="button" className="m-button m-button--secondary" onClick={playAgain}>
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
  // Otto's gentle lines for maths (the shared "help" lines talk about clock hands).
  const ottoLine = wasRight ? otto.line : tt(`otto.wrong.${ottoWrongLine(question, index)}`);
  let nextLabel = tt(isLast ? 'finish' : 'next');
  if (showWhy) nextLabel = tt('why.gotIt');
  // BUG-0022: "Got it" sits in the flow right after the explanation (never sticky); "Next" after
  // a right answer stays below the answers.
  const nextButton = (
    <button
      type="button"
      className={`m-button m-next${showWhy ? ' m-next--got-it game-got-it' : ''}`}
      ref={nextRef}
      onClick={next}
    >
      {nextLabel}
    </button>
  );
  const part = (which: 'a' | 'b' | 'c', n: number) =>
    question.blank === which ? (
      <span className="m-blank" data-testid="m-blank">
        {picked !== null ? answer : '?'}
      </span>
    ) : (
      <span>{n}</span>
    );

  return (
    <section className="math" data-testid="math" data-locale={locale}>
      <div className="m-meta">
        <span className="m-badge">{tt('level', { level })}</span>
        <span data-testid="m-progress">
          {tt('progress', { n: index + 1, total: questions.length })}
        </span>
      </div>
      <div className="m-question" ref={questionRef} tabIndex={-1}>
        <p className="m-question__prompt">
          {tt(question.blank === 'c' ? 'question.result' : 'question.missing')}
        </p>
        <p className="m-problem" data-testid="m-problem" data-problem={formatProblem(question)}>
          <span className="m-sr-only">{spoken(tt, question)}</span>
          <span className="m-problem__visual" aria-hidden="true" dir="ltr">
            {part('a', question.a)}
            <span>{sign(question.op)}</span>
            {part('b', question.b)}
            <span>=</span>
            {part('c', resultOf(question))}
          </span>
        </p>
      </div>
      <div className="m-feedback-slot" role="status" aria-live="polite">
        {picked !== null ? (
          <p
            className={`m-feedback m-feedback--${wasRight ? 'right' : 'wrong'}`}
            data-testid="m-feedback"
          >
            <FeedbackIcon right={wasRight} />
            <span>
              {wasRight
                ? tt('feedback.right')
                : `${tt('feedback.wrong')} ${tt('feedback.answer', { answer })}`}
            </span>
            {showStreak ? <StreakCounter count={run} label={tt('streak', { n: run })} /> : null}
          </p>
        ) : null}
        {picked !== null ? <GameMascot mood={otto.mood}>{ottoLine}</GameMascot> : null}
        {showWhy ? (
          <WhyRegion ref={whyRef} label={tt('why.title')}>
            <MathExplanation problem={question} t={tt} />
          </WhyRegion>
        ) : null}
      </div>
      {showWhy ? nextButton : null}
      {/* The grid picks one or two columns itself (BUG-0036); `--long` only shrinks the font. */}
      <div
        className={`m-options${Math.max(...question.options) >= 100 ? ' m-options--long' : ''}`}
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
              className={`m-option${state ? ` m-option--${state}` : ''}`}
              data-state={state || undefined}
              disabled={picked !== null}
              onClick={() => choose(option)}
            >
              {state ? <FeedbackIcon right={state === 'right'} /> : null}
              <span>{option}</span>
            </button>
          );
        })}
      </div>
      {picked !== null && !showWhy ? nextButton : null}
    </section>
  );
}

/** A check (right) or a cross (wrong). Decorative: the text next to it says the same. */
function FeedbackIcon({ right }: { right: boolean }) {
  return (
    <svg className="m-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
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

import { useEffect, useRef, useState, type ReactNode } from 'react';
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
import type { AppComponentProps, AppProgress, Locale } from '../../types';
import { explain, type Line } from '../logic/explain';
import {
  answerAmount,
  answerOf,
  choiceKey,
  clampMeasureLevel,
  makeRound,
  MAX_LEVEL,
  questionKey,
  ROUND_LENGTH,
  seededRng,
  type AskedQuestion,
  type Choice,
  type Question,
} from '../logic/generate';
import { isMixed, type Unit } from '../logic/units';
import { isRight, type MeasureAnswer, type MeasureData, type MeasureResult } from '../server';
import { amountText, AmountView, pluralOf, rich, type T } from './format';
import { Staircase } from './Staircase';
import { TimeLadder } from './TimeLadder';
import './measure-lab.css';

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
      progress: AppProgress<MeasureData>;
    };

const MAX_MS = 600_000;
const elapsedSince = (start: number) =>
  Math.min(MAX_MS, Math.max(0, Math.round(Date.now() - start)));

const newRound = (progress: AppProgress<MeasureData>, seed = Date.now()): AskedQuestion[] =>
  makeRound(clampMeasureLevel(progress.level), seededRng(seed));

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

/** The key of a line, with its plural form ("down.one" / "down.other") when it has one. */
const lineKey = (line: Line, locale: Locale) =>
  line.count === undefined ? `why.${line.key}` : `why.${line.key}.${pluralOf(locale, line.count)}`;

/**
 * "Let's look at the units" after a wrong answer: the unit staircase (metric) or the time
 * ladder with the from and to steps lit, the rule, the worked line and the named slip.
 */
export function MeasureExplanation({
  question,
  chosen,
  t,
  locale,
}: {
  question: Question;
  chosen: Choice;
  t: T;
  locale: Locale;
}) {
  const why = explain(question, chosen);
  return (
    <div className="ml-why" data-testid="ml-why">
      <p className="ml-why__title">{t('why.title')}</p>
      {why.type === 'stairs' ? (
        <Staircase dimension={why.dimension} from={why.from} to={why.to} t={t} />
      ) : (
        <TimeLadder from={why.from} to={why.to} t={t} />
      )}
      {why.lines.map((line) => (
        <p
          key={line.key}
          className={`ml-why__line${line.key.startsWith('slip.') ? ' ml-why__mistake' : ''}`}
          data-testid="ml-why-line"
          data-line={line.key}
        >
          {rich(t, locale, lineKey(line, locale), line.params)}
        </p>
      ))}
    </div>
  );
}

/** "? cm", or "? h ? min" for a mixed answer. */
function blankIn(t: T, to: Unit): string {
  if (!isMixed(to)) return `?\u00a0${t(`unit.${to}`)}`;
  const [a, b] = to === 'hmin' ? ['h', 'min'] : ['min', 's'];
  return `?\u00a0${t(`unit.${a}`)} ?\u00a0${t(`unit.${b}`)}`;
}

/** What is asked, above the answers. */
function QuestionView({ q, t, locale }: { q: Question; t: T; locale: Locale }) {
  if (q.kind === 'compare') {
    return (
      <>
        <p className="ml-question__prompt">{t('question.compare')}</p>
        <ul className="ml-pair">
          <li>
            <AmountView a={q.q} t={t} locale={locale} className="ml-amount--big" />
          </li>
          <li>
            <AmountView a={q.b!} t={t} locale={locale} className="ml-amount--big" />
          </li>
        </ul>
      </>
    );
  }
  const to = q.to!;
  return (
    <>
      <p className="ml-question__prompt">
        {rich(t, locale, 'question.convert', {
          amount: { type: 'amount', amount: q.q },
          unit: t(`unitName.${to}.other`),
        })}
      </p>
      {/* The same question as a sum; the prompt above already says it in words. */}
      <p className="ml-equation" aria-hidden="true" data-testid="ml-equation">
        <span className="ml-nowrap">{amountText(t, locale, q.q)}</span>{' '}
        <span className="ml-nowrap">= {blankIn(t, to)}</span>
      </p>
    </>
  );
}

/** What an answer button shows. */
function OptionView({
  q,
  option,
  t,
  locale,
}: {
  q: Question;
  option: Choice;
  t: T;
  locale: Locale;
}) {
  if (typeof option === 'number') {
    return <AmountView a={{ base: option, unit: q.to! }} t={t} locale={locale} />;
  }
  if (option === 'left') return <AmountView a={q.q} t={t} locale={locale} />;
  if (option === 'right') return <AmountView a={q.b!} t={t} locale={locale} />;
  return <span>{t('answer.same')}</span>;
}

/** "The right answer is 300 cm.", "0,8 kg is more.", "They are the same." */
function rightAnswerLine(q: Question, t: T, locale: Locale): ReactNode {
  const answer = answerOf(q);
  if (typeof answer === 'number') {
    return rich(t, locale, 'feedback.answer', {
      answer: { type: 'amount', amount: answerAmount(q) },
    });
  }
  if (answer === 'same') return t('answer.same');
  return rich(t, locale, 'feedback.more', {
    amount: { type: 'amount', amount: answer === 'left' ? q.q : q.b! },
  });
}

/**
 * "Measuring lab" (ENH-0058): a round of 10 questions about units ("How much is 3 m in
 * centimetres?", "Which is more?"). After an answer the right button is marked green with a
 * check and a wrong pick red with a cross, plus a text line. After a wrong pick the unit
 * staircase (or the time ladder) is drawn with the worked line; Otto cheers or helps. The round
 * goes to the server, which decides XP, stars and the level.
 */
export default function MeasureLabApp({
  locale,
  progress,
  submitResult,
  exit,
  setRoundInProgress,
}: AppComponentProps<MeasureData>) {
  const { t } = useTranslation('app.measure-lab' as never);
  const tt = t as unknown as T;
  const { t: tm } = useTranslation('mascot');

  const [current, setCurrent] = useState(progress);
  const [questions, setQuestions] = useState(() => newRound(progress));
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<MeasureAnswer[]>([]);
  const [picked, setPicked] = useState<Choice | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: 'play' });
  const shownAt = useRef(0);
  const questionRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const whyRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  const question = questions[index]!;
  const level = clampMeasureLevel(current.level);
  const isLast = index === questions.length - 1;
  const answerKey = choiceKey(answerOf(question));
  const wasRight = picked !== null && choiceKey(picked) === answerKey;
  const otto = useMascotReaction(wasRight, index);

  // After an answer: right -> "Next"; wrong -> the explanation, with the question kept in view
  // (BUG-0012); "Got it" is the next Tab stop (BUG-0022).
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

  function choose(option: Choice) {
    if (picked !== null) return;
    const { kind, q, to, b } = question;
    setPicked(option);
    setAnswers((all) => [
      ...all,
      {
        kind,
        q: { base: q.base, unit: q.unit },
        ...(to === undefined ? {} : { to }),
        ...(b === undefined ? {} : { b: { base: b.base, unit: b.unit } }),
        chosen: option,
        ms: elapsedSince(shownAt.current),
      },
    ]);
  }

  async function send(all: MeasureAnswer[]) {
    setPhase({ name: 'saving' });
    try {
      const res = await submitResult({ answers: all } satisfies MeasureResult);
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
      <section className="ml" data-testid="measure-lab" data-locale={locale}>
        <p aria-busy="true">{tt('result.saving')}</p>
      </section>
    );
  }

  if (phase.name === 'error') {
    return (
      <section className="ml" data-testid="measure-lab" data-locale={locale}>
        <p className="error-message" role="alert">
          {tt('result.error')}
        </p>
        <div className="ml-actions">
          <TryAgainButton className="ml-button" onClick={() => void send(answers)}>
            {tt('result.retry')}
          </TryAgainButton>
          {/* ENH-0054: the host's "Back to menu" is the only leave button here. */}
        </div>
      </section>
    );
  }

  if (phase.name === 'done') {
    const data: Partial<MeasureData> = phase.progress.data ?? {};
    const after = clampMeasureLevel(phase.progress.level);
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
      <section className="ml ml-result" data-testid="measure-lab" data-locale={locale}>
        <div className="ml-result__head">
          <div className="ml-result__mascot">
            <Mascot mood={mood} size="m" />
          </div>
          <div className="ml-result__intro">
            <h2 className="ml-result__title" ref={resultRef} tabIndex={-1}>
              {tt('result.title', { correct: phase.correct, total: ROUND_LENGTH })}
            </h2>
            <p className="ml-result__otto" data-testid="ml-otto-line" data-mood={mood}>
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
        <p className="ml-result__xp" data-testid="ml-xp">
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
          <p className="ml-result__level" data-testid="ml-level-line">
            {line}
          </p>
        ) : null}
        {sameAsLevelLine ? null : (
          <p className="ml-result__goal" data-testid="ml-goal">
            {goalLine(tt, nextGoal(after, data.goodRounds ?? 0, MAX_LEVEL))}
          </p>
        )}
        <div className="ml-actions">
          <button type="button" className="ml-button" onClick={exit}>
            {tt('result.home')}
          </button>
          <button type="button" className="ml-button ml-button--secondary" onClick={playAgain}>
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
  const ottoLine = wasRight
    ? otto.line
    : tt(question.kind === 'time' ? 'otto.lookTime' : 'otto.look');
  let nextLabel = tt(isLast ? 'finish' : 'next');
  if (showWhy) nextLabel = tt('why.gotIt');
  // BUG-0022: "Got it" sits in the flow right after the explanation (never sticky); "Next" after
  // a right answer stays below the answers.
  const nextButton = (
    <button
      type="button"
      className={`ml-button ml-next${showWhy ? ' ml-next--got-it game-got-it' : ''}`}
      ref={nextRef}
      onClick={next}
    >
      {nextLabel}
    </button>
  );

  return (
    <section className="ml" data-testid="measure-lab" data-locale={locale}>
      <div className="ml-meta">
        <span className="ml-badge">{tt('level', { level })}</span>
        <span data-testid="ml-progress">
          {tt('progress', { n: index + 1, total: questions.length })}
        </span>
      </div>
      <div
        className="ml-question"
        ref={questionRef}
        tabIndex={-1}
        data-testid="ml-question"
        data-kind={question.kind}
        data-question={questionKey(question)}
      >
        <QuestionView q={question} t={tt} locale={locale} />
      </div>
      <div className="ml-feedback-slot" role="status" aria-live="polite">
        {picked !== null ? (
          <p
            className={`ml-feedback ml-feedback--${wasRight ? 'right' : 'wrong'}`}
            data-testid="ml-feedback"
          >
            <FeedbackIcon right={wasRight} />
            <span>
              {wasRight ? (
                tt('feedback.right')
              ) : (
                <>
                  {tt('feedback.wrong')} {rightAnswerLine(question, tt, locale)}
                </>
              )}
            </span>
            {showStreak ? <StreakCounter count={run} label={tt('streak', { n: run })} /> : null}
          </p>
        ) : null}
        {picked !== null ? <GameMascot mood={otto.mood}>{ottoLine}</GameMascot> : null}
        {showWhy ? (
          <WhyRegion ref={whyRef} label={tt('why.title')}>
            <MeasureExplanation question={question} chosen={picked} t={tt} locale={locale} />
          </WhyRegion>
        ) : null}
      </div>
      {showWhy ? nextButton : null}
      <div
        className={`ml-options ml-options--${question.kind}`}
        role="group"
        aria-label={tt('options')}
      >
        {question.options.map((option) => {
          const key = choiceKey(option);
          let state = '';
          if (picked !== null && key === answerKey) state = 'right';
          else if (picked !== null && key === choiceKey(picked)) state = 'wrong';
          return (
            <button
              key={key}
              type="button"
              className={`ml-option${state ? ` ml-option--${state}` : ''}`}
              data-state={state || undefined}
              data-value={key}
              disabled={picked !== null}
              onClick={() => choose(option)}
            >
              {state ? <FeedbackIcon right={state === 'right'} /> : null}
              <OptionView q={question} option={option} t={tt} locale={locale} />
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
    <svg className="ml-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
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

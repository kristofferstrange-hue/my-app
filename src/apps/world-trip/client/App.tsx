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
import {
  explainWrong,
  explainWrongFlag,
  flagColoursParams,
  ottoWrongLine,
  whyParams,
} from '../logic/explain';
import {
  clampLevel,
  isFlagKind,
  makeRound,
  MAX_LEVEL,
  ROUND_LENGTH,
  seededRng,
  type Question,
} from '../logic/questions';
import { isRight, type WorldTripAnswer, type WorldTripData, type WorldTripResult } from '../server';
import { Flag } from './Flag';
import './world-trip.css';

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
      progress: AppProgress<WorldTripData>;
    };

const MAX_MS = 600_000;
const elapsedSince = (start: number) =>
  Math.min(MAX_MS, Math.max(0, Math.round(Date.now() - start)));

const newRound = (progress: AppProgress<WorldTripData>, seed = Date.now()): Question[] =>
  makeRound(clampLevel(progress.level), seededRng(seed));

/**
 * What a name option button shows: a capital for "What is the capital of ...?", else a country.
 * (A `countryToFlag` option shows a flag and is named "Flag 2" instead.)
 */
const optionLabel = (tt: T, q: Question, code: string) =>
  tt(q.kind === 'capitalOf' ? `capital.${code}` : `country.${code}`);

function prompt(tt: T, q: Question): string {
  switch (q.kind) {
    case 'capitalOf':
      return tt('question.capitalOf', { country: tt(`country.${q.country}`) });
    case 'countryOf':
      return tt('question.countryOf', { capital: tt(`capital.${q.country}`) });
    case 'flagToCountry':
      return tt('question.flagToCountry');
    default:
      return tt('question.countryToFlag', { country: tt(`country.${q.country}`) });
  }
}

/** "The right answer is Oslo." or, when the options are flags, "The right flag is number 2." */
function rightAnswerLine(tt: T, q: Question): string {
  if (q.kind === 'countryToFlag') {
    return tt('feedback.answerFlag', { n: q.options.indexOf(q.country) + 1 });
  }
  return tt('feedback.answer', { answer: optionLabel(tt, q, q.country) });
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

/**
 * After a wrong answer: the right fact with its region, what the pick really is, the
 * "easy to mix up" line for look-alikes, and a "Country → Capital" card for both countries.
 * Stays until "Got it".
 */
export function WorldTripExplanation({
  answer,
  t,
}: {
  answer: Pick<WorldTripAnswer, 'kind' | 'country' | 'chosen'>;
  t: T;
}) {
  const { lines, card } = explainWrong(answer);
  const lookup = (key: string) => t(key);
  return (
    <div className="wt-why" data-testid="wt-why">
      <p className="wt-why__title">{t('why.title')}</p>
      <ul className="wt-why__lines">
        {lines.map((line) => (
          <li key={line.key} data-key={line.key}>
            {t(`why.${line.key}`, whyParams(line, lookup))}
          </li>
        ))}
      </ul>
      <div className="wt-card" data-testid="wt-card">
        <p className="wt-card__title">{t('why.card')}</p>
        <ul className="wt-card__rows">
          {card.map((code, i) => (
            <li key={code} className={`wt-card__row wt-card__row--${i === 0 ? 'right' : 'picked'}`}>
              <FeedbackIcon right={i === 0} />
              <span>
                {t(`country.${code}`)} <span aria-hidden="true">→</span>{' '}
                <span className="wt-sr-only">: </span>
                {t(`capital.${code}`)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/**
 * After a wrong flag answer (ENH-0050): the right flag and the picked one side by side, each
 * named by its country (the text alternative), one hint on the difference ("Look at the order of
 * the stripes.") and the colours of both ("Ireland: green, white, orange.").
 */
export function WorldTripFlagExplanation({
  answer,
  t,
}: {
  answer: Pick<WorldTripAnswer, 'country' | 'chosen'>;
  t: T;
}) {
  const { hint, flags } = explainWrongFlag(answer);
  const lookup = (key: string) => t(key);
  return (
    <div className="wt-why" data-testid="wt-why">
      <p className="wt-why__title">{t('why.title')}</p>
      <div className="wt-flag-pair" data-testid="wt-flag-pair">
        {flags.map((f, i) => {
          const name = t(`country.${f.country}`);
          const role = t(i === 0 ? 'why.flagRight' : 'why.flagPicked');
          return (
            <figure
              key={f.country}
              className={`wt-flag-pair__item wt-flag-pair__item--${i === 0 ? 'right' : 'picked'}`}
            >
              <Flag code={f.country} label={`${role} ${name}`} className="wt-flag--why" />
              {/* The flag's text alternative already says this. */}
              <figcaption className="wt-flag-pair__caption" aria-hidden="true">
                <FeedbackIcon right={i === 0} />
                <span className="wt-flag-pair__name">{name}</span>
              </figcaption>
            </figure>
          );
        })}
      </div>
      <ul className="wt-why__lines">
        <li data-key="hint" data-hint={hint}>
          {t(`why.hint.${hint}`)}
        </li>
        {flags.map((f) => (
          <li key={f.country} data-key="flagColours">
            {t(
              f.emblem ? 'why.flagColoursEmblem' : 'why.flagColours',
              flagColoursParams(f, lookup),
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * "World trip" (ENH-0045): a round of 10 questions about the countries and capitals of Europe,
 * 4 name buttons each, in the same shell as Math: green check / red cross, Otto, the
 * explanation after a wrong pick, and a result screen. The server decides XP, stars and level.
 */
export default function WorldTripApp({
  locale,
  progress,
  submitResult,
  exit,
  setRoundInProgress,
}: AppComponentProps<WorldTripData>) {
  const { t } = useTranslation('app.world-trip' as never);
  const tt = t as unknown as T;
  const { t: tm } = useTranslation('mascot');

  const [current, setCurrent] = useState(progress);
  const [questions, setQuestions] = useState(() => newRound(progress));
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<WorldTripAnswer[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: 'play' });
  const shownAt = useRef(0);
  const questionRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const whyRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  const question = questions[index]!;
  const level = clampLevel(current.level);
  const isLast = index === questions.length - 1;
  const wasRight = picked !== null && picked === question.country;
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

  function choose(option: string) {
    if (picked !== null) return;
    setPicked(option);
    setAnswers((all) => [
      ...all,
      {
        kind: question.kind,
        country: question.country,
        chosen: option,
        ms: elapsedSince(shownAt.current),
      },
    ]);
  }

  async function send(all: WorldTripAnswer[]) {
    setPhase({ name: 'saving' });
    try {
      const res = await submitResult({ answers: all } satisfies WorldTripResult);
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
      <section className="world-trip" data-testid="world-trip" data-locale={locale}>
        <p aria-busy="true">{tt('result.saving')}</p>
      </section>
    );
  }

  if (phase.name === 'error') {
    return (
      <section className="world-trip" data-testid="world-trip" data-locale={locale}>
        <p className="error-message" role="alert">
          {tt('result.error')}
        </p>
        <div className="wt-actions">
          <TryAgainButton className="wt-button" onClick={() => void send(answers)}>
            {tt('result.retry')}
          </TryAgainButton>
          {/* ENH-0054: no own "Back to the start page" here. The host's "Back to menu" is the
              only leave button and asks "Leave this round?" (round still in progress). */}
        </div>
      </section>
    );
  }

  if (phase.name === 'done') {
    const data: Partial<WorldTripData> = phase.progress.data ?? {};
    const after = clampLevel(phase.progress.level);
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
      <section className="world-trip wt-result" data-testid="world-trip" data-locale={locale}>
        <div className="wt-result__head">
          <div className="wt-result__mascot">
            <Mascot mood={mood} size="m" />
          </div>
          <div className="wt-result__intro">
            <h2 className="wt-result__title" ref={resultRef} tabIndex={-1}>
              {tt('result.title', { correct: phase.correct, total: ROUND_LENGTH })}
            </h2>
            <p className="wt-result__otto" data-testid="wt-otto-line" data-mood={mood}>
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
        <p className="wt-result__xp" data-testid="wt-xp">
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
          <p className="wt-result__level" data-testid="wt-level-line">
            {line}
          </p>
        ) : null}
        {sameAsLevelLine ? null : (
          <p className="wt-result__goal" data-testid="wt-goal">
            {goalLine(tt, nextGoal(after, data.goodRounds ?? 0, MAX_LEVEL))}
          </p>
        )}
        <div className="wt-actions">
          <button type="button" className="wt-button" onClick={exit}>
            {tt('result.home')}
          </button>
          <button type="button" className="wt-button wt-button--secondary" onClick={playAgain}>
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
  const ottoLine = wasRight ? otto.line : tt(`otto.wrong.${ottoWrongLine(index)}`);
  let nextLabel = tt(isLast ? 'finish' : 'next');
  if (showWhy) nextLabel = tt('why.gotIt');
  // BUG-0022: "Got it" sits in the flow right after the explanation (never sticky); "Next" after
  // a right answer stays below the answers.
  const nextButton = (
    <button
      type="button"
      className={`wt-button wt-next${showWhy ? ' wt-next--got-it game-got-it' : ''}`}
      ref={nextRef}
      onClick={next}
    >
      {nextLabel}
    </button>
  );
  const flagOptions = question.kind === 'countryToFlag';

  return (
    <section className="world-trip" data-testid="world-trip" data-locale={locale}>
      <div className="wt-meta">
        <span className="wt-badge">{tt('level', { level })}</span>
        <span data-testid="wt-progress">
          {tt('progress', { n: index + 1, total: questions.length })}
        </span>
      </div>
      <div className="wt-question" ref={questionRef} tabIndex={-1}>
        <p className="wt-prompt" data-testid="wt-prompt" data-kind={question.kind}>
          {prompt(tt, question)}
        </p>
        {question.kind === 'flagToCountry' ? (
          <Flag code={question.country} label={tt('flag.toGuess')} className="wt-flag--question" />
        ) : null}
      </div>
      <div className="wt-feedback-slot" role="status" aria-live="polite">
        {picked !== null ? (
          <p
            className={`wt-feedback wt-feedback--${wasRight ? 'right' : 'wrong'}`}
            data-testid="wt-feedback"
          >
            <FeedbackIcon right={wasRight} />
            <span>
              {wasRight
                ? tt('feedback.right')
                : `${tt('feedback.wrong')} ${rightAnswerLine(tt, question)}`}
            </span>
            {showStreak ? <StreakCounter count={run} label={tt('streak', { n: run })} /> : null}
          </p>
        ) : null}
        {picked !== null ? <GameMascot mood={otto.mood}>{ottoLine}</GameMascot> : null}
        {showWhy ? (
          <WhyRegion ref={whyRef} label={tt('why.title')}>
            {isFlagKind(question.kind) ? (
              <WorldTripFlagExplanation
                answer={{ country: question.country, chosen: picked }}
                t={tt}
              />
            ) : (
              <WorldTripExplanation
                answer={{ kind: question.kind, country: question.country, chosen: picked }}
                t={tt}
              />
            )}
          </WhyRegion>
        ) : null}
      </div>
      {showWhy ? nextButton : null}
      <div
        className={`wt-options${flagOptions ? ' wt-options--flags' : ''}`}
        role="group"
        aria-label={tt('options')}
      >
        {question.options.map((option, i) => {
          let state = '';
          if (picked !== null && option === question.country) state = 'right';
          else if (option === picked) state = 'wrong';
          return (
            <button
              key={option}
              type="button"
              className={`wt-option${flagOptions ? ' wt-option--flag' : ''}${state ? ` wt-option--${state}` : ''}`}
              data-state={state || undefined}
              disabled={picked !== null}
              onClick={() => choose(option)}
              // A flag is named by its place, never by its country (that would give it away).
              aria-label={flagOptions ? tt('flag.option', { n: i + 1 }) : undefined}
            >
              {state ? <FeedbackIcon right={state === 'right'} /> : null}
              {flagOptions ? (
                <Flag code={option} className="wt-flag--option" />
              ) : (
                <span>{optionLabel(tt, question, option)}</span>
              )}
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
    <svg className="wt-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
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

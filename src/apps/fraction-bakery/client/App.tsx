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
import type { AppComponentProps, AppProgress } from '../../types';
import { explain, type Equation } from '../logic/explain';
import { formatDecimal, formatPercent, percentBlank } from '../logic/format';
import {
  answerOf,
  choiceKey,
  clampFractionLevel,
  firstOf,
  isDecimalKind,
  makeRound,
  MAX_LEVEL,
  questionKey,
  ROUND_LENGTH,
  scaledOf,
  secondOf,
  seededRng,
  type AskedQuestion,
  type Choice,
  type Fraction,
  type Question,
  type Shape,
} from '../logic/fractions';
import { isRight, type FractionAnswer, type FractionData, type FractionResult } from '../server';
import {
  Bar,
  FRACTION_MARK,
  FractionText,
  HundredBar,
  Picture,
  StackedText,
  withFraction,
} from './Pictures';
import './fraction-bakery.css';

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
      progress: AppProgress<FractionData>;
    };

const MAX_MS = 600_000;
const elapsedSince = (start: number) =>
  Math.min(MAX_MS, Math.max(0, Math.round(Date.now() - start)));

const newRound = (progress: AppProgress<FractionData>, seed = Date.now()): AskedQuestion[] =>
  makeRound(clampFractionLevel(progress.level), seededRng(seed));

/** ENH-0049: whole hundredths as the kind shows them: "75 %" or "0,75" in the locale. */
const hundredthsText = (q: Question, h: number, locale: string): string =>
  isDecimalKind(q.kind) ? formatDecimal(h, locale) : formatPercent(h, locale);

/** The words for a half answer. */
const HALF_WORD = { gt: 'more', lt: 'less', eq: 'exactly' } as const;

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

/** A stacked fraction with its spoken name ("3 of 8"). */
function Frac({ f, t, className }: { f: Fraction; t: T; className?: string }) {
  return <FractionText f={f} label={t('say.fraction', { n: f.n, d: f.d })} className={className} />;
}

/** A pizza or bar with its text alternative. */
function Pic({
  shape,
  f,
  t,
  numbered,
  cut,
  className,
}: {
  shape: Shape;
  f: Fraction;
  t: T;
  numbered?: boolean;
  cut?: number;
  className?: string;
}) {
  return (
    <Picture
      shape={shape}
      n={f.n}
      d={f.d}
      cut={cut}
      label={t(`say.${shape}`, { n: f.n, d: f.d })}
      numbered={numbered}
      className={className}
    />
  );
}

/** A translated line with `{{fraction}}` drawn stacked. */
function lineWith(t: T, key: string, params: Record<string, unknown>, f: Fraction): ReactNode {
  return withFraction(t(key, { ...params, fraction: FRACTION_MARK }), <Frac f={f} t={t} />);
}

/** Two fractions as bars of the same length, one above the other, each with its fraction. */
function SameLengthBars({ bars, t }: { bars: [Fraction, Fraction]; t: T }) {
  return (
    <ul className="fb-bars" aria-label={t('why.bars')} data-testid="fb-bars">
      {bars.map((f, i) => (
        <li key={i} className="fb-bars__row" data-testid="fb-bar-row">
          <Frac f={f} t={t} className="fb-frac--small" />
          <Bar n={f.n} d={f.d} label={t('say.bar', { n: f.n, d: f.d })} className="fb-bar--why" />
        </li>
      ))}
    </ul>
  );
}

/**
 * ENH-0048: `2/4 = (2 × 2)/(4 × 2) = 4/8` or `6/8 = (6 : 2)/(8 : 2) = 3/4`, one image with a
 * spoken name ("2 of 4 is the same as 4 of 8").
 */
function EquationLine({ eq, t }: { eq: Equation; t: T }) {
  const sign = t(`sign.${eq.op}`);
  const say = (f: Fraction) => t('say.fraction', { n: f.n, d: f.d });
  return (
    <p
      className="fb-equation fb-equation--why"
      role="img"
      aria-label={t('say.equation', { a: say(eq.from), b: say(eq.to) })}
      data-testid="fb-equation"
    >
      <StackedText top={String(eq.from.n)} bottom={String(eq.from.d)} />
      <span className="fb-equation__sign">=</span>
      <StackedText
        top={`${eq.from.n} ${sign} ${eq.k}`}
        bottom={`${eq.from.d} ${sign} ${eq.k}`}
        className="fb-frac--work"
      />
      <span className="fb-equation__sign">=</span>
      <StackedText top={String(eq.to.n)} bottom={String(eq.to.d)} />
    </p>
  );
}

/** ENH-0048: the same amount twice, the finer picture with its thin cut lines. */
function CutPictures({
  shape,
  pictures,
  t,
}: {
  shape: Shape;
  pictures: { fraction: Fraction; cut: number }[];
  t: T;
}) {
  return (
    <ul
      className={`fb-cut-pics fb-cut-pics--${shape}`}
      aria-label={t('why.pictures')}
      data-testid="fb-cut-pics"
    >
      {pictures.map(({ fraction, cut }, i) => (
        <li key={i} className="fb-cut-pics__item" data-testid="fb-cut-pic">
          <Frac f={fraction} t={t} className="fb-frac--small" />
          <Pic shape={shape} f={fraction} t={t} cut={cut} className="fb-pic--cut" />
        </li>
      ))}
    </ul>
  );
}

/**
 * ENH-0049: `3/4 = 75/100 = 75 % = 0,75` (7/100 skips the repeated `7/100`), one image with a
 * spoken name ("3 of 4 is 75% and 0.75").
 */
function ChainLine({ f, h, t, locale }: { f: Fraction; h: number; t: T; locale: string }) {
  const pct = formatPercent(h, locale);
  const dec = formatDecimal(h, locale);
  const eq = <span className="fb-equation__sign">=</span>;
  return (
    <p
      className="fb-equation fb-equation--why fb-chain"
      role="img"
      aria-label={t('say.chain', { a: t('say.fraction', { n: f.n, d: f.d }), pct, dec })}
      data-testid="fb-chain"
    >
      <StackedText top={String(f.n)} bottom={String(f.d)} />
      {f.d === 100 ? null : (
        <>
          {eq}
          <StackedText top={String(h)} bottom="100" className="fb-frac--work" />
        </>
      )}
      {eq}
      <span className="fb-chain__value" data-testid="fb-chain-percent">
        {pct}
      </span>
      {eq}
      <span className="fb-chain__value" data-testid="fb-chain-decimal">
        {dec}
      </span>
    </p>
  );
}

/** Lines that call out a slip, in the mistake style. */
const MISTAKE_LINES = new Set(['swapped', 'slip']);

/**
 * "Let's look at the slices" after a wrong answer: the picture with its slices numbered (name,
 * pick), the two fractions as bars of the same length (half, compare), the two pictures of
 * the same amount with the cut lines and the equation (equiv, simplify), or the 100-square
 * chocolate bar with the chain fraction = hundredths = percent = decimal (ENH-0049), and the
 * rule lines.
 */
export function FractionExplanation({
  question,
  chosen,
  t,
  locale = 'en',
}: {
  question: Question;
  chosen: Choice;
  t: T;
  locale?: string;
}) {
  const why = explain(question, chosen);
  const f = firstOf(question);
  // ENH-0049: percents and decimals in the lines, formatted for the locale.
  const numbers = (params: Record<string, number>): Record<string, unknown> =>
    why.type === 'hundred'
      ? {
          ...params,
          pct: formatPercent(why.h, locale),
          dec: formatDecimal(why.h, locale),
          ...(params.wrong === undefined ? {} : { wrongDec: formatDecimal(params.wrong, locale) }),
        }
      : params;
  return (
    <div className="fb-why" data-testid="fb-why">
      <p className="fb-why__title">{t('why.title')}</p>
      {why.type === 'slices' ? (
        <Pic shape={why.shape} f={why.fraction} t={t} numbered className="fb-pic--why" />
      ) : null}
      {why.type === 'bars' ? <SameLengthBars bars={why.bars} t={t} /> : null}
      {why.type === 'cut' ? (
        <>
          <CutPictures shape={why.shape} pictures={why.pictures} t={t} />
          <EquationLine eq={why.equation} t={t} />
        </>
      ) : null}
      {why.type === 'hundred' ? (
        <>
          <HundredBar
            h={why.h}
            label={t('say.hundred', { count: why.h })}
            className="fb-pic--why"
          />
          <ChainLine f={why.fraction} h={why.h} t={t} locale={locale} />
        </>
      ) : null}
      {why.lines.map((line) => (
        <p
          key={line.key}
          className={`fb-why__line${MISTAKE_LINES.has(line.key) ? ' fb-why__mistake' : ''}`}
          data-testid="fb-why-line"
          data-line={line.key}
        >
          {lineWith(t, `why.${line.key}`, numbers(line.params), f)}
        </p>
      ))}
    </div>
  );
}

/** A fraction with one number hidden ("?/8"), or the whole fraction. */
function MaybeBlank({ f, hide, t }: { f: Fraction; hide: 'n' | 'd' | null; t: T }) {
  const top = hide === 'n' ? '?' : String(f.n);
  const bottom = hide === 'd' ? '?' : String(f.d);
  return (
    <StackedText
      top={top}
      bottom={bottom}
      label={t('say.fraction', { n: top, d: bottom })}
      className="fb-frac--big"
    />
  );
}

/** Which part of a completed fraction is the number on an equiv button. */
const blankPart = (q: Question, f: Fraction): number => (q.blank === 'd' ? f.d : f.n);

/** ENH-0049: "? %" or "?" with the question mark in the dashed missing-number box. */
function BlankValue({ text }: { text: string }) {
  const [before, after] = text.split('?');
  return (
    <span className="fb-value fb-value--big">
      {before}
      <span className="fb-frac__blank" data-testid="fb-blank">
        ?
      </span>
      {after}
    </span>
  );
}

/** What is asked, above the answers. */
function QuestionView({ q, t, locale }: { q: Question; t: T; locale: string }) {
  switch (q.kind) {
    case 'toPercent':
    case 'toDecimal':
      // ENH-0049: "3/4 = ? %" / "3/4 = ?" (write it as a decimal).
      return (
        <>
          <p className="fb-question__prompt">{t(`question.${q.kind}`)}</p>
          <p className="fb-equation" data-testid="fb-equation-question">
            <Frac f={firstOf(q)} t={t} className="fb-frac--big" />
            <span className="fb-equation__sign fb-equation__sign--big">=</span>
            <BlankValue text={q.kind === 'toPercent' ? percentBlank(locale) : '?'} />
          </p>
        </>
      );
    case 'fromPercent':
    case 'fromDecimal':
      // ENH-0049: "75 %" / "0,75": which fraction is it?
      return (
        <>
          <p className="fb-question__prompt">{t('question.whichFraction')}</p>
          <p className="fb-value fb-value--big" data-testid="fb-value">
            {hundredthsText(q, (q.n * 100) / q.d, locale)}
          </p>
        </>
      );
    case 'equiv':
      if (q.blank === 'pic') {
        return (
          <>
            <p className="fb-question__prompt">{t('question.same')}</p>
            <div className="fb-question__same">
              <Frac f={firstOf(q)} t={t} className="fb-frac--big" />
              <Pic shape={q.shape} f={firstOf(q)} t={t} className="fb-pic--question" />
            </div>
          </>
        );
      }
      // "2/4 = ?/8" hides the top on the right; "3/? = 9/12" the bottom on the left.
      return (
        <>
          <p className="fb-question__prompt">{t('question.missing')}</p>
          <p className="fb-equation" data-testid="fb-equation-question">
            <MaybeBlank f={firstOf(q)} hide={q.blank === 'd' ? 'd' : null} t={t} />
            <span className="fb-equation__sign fb-equation__sign--big">=</span>
            <MaybeBlank f={scaledOf(q)} hide={q.blank === 'n' ? 'n' : null} t={t} />
          </p>
        </>
      );
    case 'simplify':
      return (
        <>
          <p className="fb-question__prompt">{t('question.simplify')}</p>
          <Frac f={firstOf(q)} t={t} className="fb-frac--big" />
        </>
      );
    case 'name':
    case 'half':
      return (
        <>
          <p className="fb-question__prompt">{t(`question.${q.kind}`)}</p>
          <Pic shape={q.shape} f={firstOf(q)} t={t} className="fb-pic--question" />
        </>
      );
    case 'pick':
      return (
        <p className="fb-question__prompt fb-question__prompt--pick">
          {lineWith(t, 'question.pick', {}, firstOf(q))}
        </p>
      );
    case 'compare':
      return (
        <>
          <p className="fb-question__prompt">{t('question.compare')}</p>
          <ul className="fb-pair" aria-label={t('say.pair')}>
            <li>
              <Frac f={firstOf(q)} t={t} className="fb-frac--big" />
            </li>
            <li>
              <Frac f={secondOf(q)} t={t} className="fb-frac--big" />
            </li>
          </ul>
        </>
      );
  }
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
  locale: string;
}) {
  if (typeof option === 'number') {
    return <span className="fb-option__number">{hundredthsText(q, option, locale)}</span>;
  }
  if (typeof option !== 'string') {
    if (q.kind === 'equiv' && q.blank !== 'pic') {
      return <span className="fb-option__number">{blankPart(q, option)}</span>;
    }
    if (q.kind === 'pick' || q.kind === 'equiv')
      return <Pic shape={q.shape} f={option} t={t} className="fb-pic--option" />;
    return <Frac f={option} t={t} />;
  }
  if (q.kind === 'half') return <span>{t(`answer.${HALF_WORD[option]}`)}</span>;
  if (option === 'gt') return <Frac f={firstOf(q)} t={t} />;
  if (option === 'lt') return <Frac f={secondOf(q)} t={t} />;
  return <span>{t('answer.same')}</span>;
}

/** "The right answer is 3/8.", "... is 75 %.", "It is less than half.", "5/8 is bigger." */
function rightAnswerLine(q: Question, t: T, locale: string): ReactNode {
  const answer = answerOf(q);
  if (typeof answer === 'number') {
    return t('feedback.answer', { answer: hundredthsText(q, answer, locale) });
  }
  if (typeof answer !== 'string') {
    return withFraction(t('feedback.answer', { answer: FRACTION_MARK }), <Frac f={answer} t={t} />);
  }
  if (q.kind === 'half') return t(`feedback.half.${HALF_WORD[answer]}`);
  if (answer === 'eq') return t('answer.same');
  return lineWith(t, 'feedback.bigger', {}, answer === 'gt' ? firstOf(q) : secondOf(q));
}

/**
 * "Fraction bakery" (ENH-0044): a round of 10 questions about pizzas and bars cut into equal
 * slices ("What fraction is coloured?", "Which picture shows 3/4?", "More than half?", "Which
 * is bigger?"), equal fractions and simplest form (ENH-0048), percent and decimals on the
 * 100-square bar (ENH-0049). After an answer the right button is marked green with a check and a wrong pick
 * red with a cross, plus a text line. After a wrong pick the slices are drawn and counted; Otto
 * cheers or helps. The round goes to the server, which decides XP, stars and the level.
 */
export default function FractionBakeryApp({
  locale,
  progress,
  submitResult,
  exit,
  setRoundInProgress,
}: AppComponentProps<FractionData>) {
  const { t } = useTranslation('app.fraction-bakery' as never);
  const tt = t as unknown as T;
  const { t: tm } = useTranslation('mascot');

  const [current, setCurrent] = useState(progress);
  const [questions, setQuestions] = useState(() => newRound(progress));
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<FractionAnswer[]>([]);
  const [picked, setPicked] = useState<Choice | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: 'play' });
  const shownAt = useRef(0);
  const questionRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const whyRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  const question = questions[index]!;
  const level = clampFractionLevel(current.level);
  const isLast = index === questions.length - 1;
  const answerKey = choiceKey(answerOf(question));
  const wasRight = picked !== null && choiceKey(picked) === answerKey;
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

  function choose(option: Choice) {
    if (picked !== null) return;
    const { kind, shape, n, d, n2, d2, k, blank } = question;
    setPicked(option);
    setAnswers((all) => [
      ...all,
      {
        kind,
        shape,
        n,
        d,
        ...(n2 === undefined ? {} : { n2 }),
        ...(d2 === undefined ? {} : { d2 }),
        ...(k === undefined ? {} : { k }),
        ...(blank === undefined ? {} : { blank }),
        chosen: typeof option === 'object' ? { n: option.n, d: option.d } : option,
        ms: elapsedSince(shownAt.current),
      },
    ]);
  }

  async function send(all: FractionAnswer[]) {
    setPhase({ name: 'saving' });
    try {
      const res = await submitResult({ answers: all } satisfies FractionResult);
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
      <section className="fb" data-testid="fraction-bakery" data-locale={locale}>
        <p aria-busy="true">{tt('result.saving')}</p>
      </section>
    );
  }

  if (phase.name === 'error') {
    return (
      <section className="fb" data-testid="fraction-bakery" data-locale={locale}>
        <p className="error-message" role="alert">
          {tt('result.error')}
        </p>
        <div className="fb-actions">
          <TryAgainButton className="fb-button" onClick={() => void send(answers)}>
            {tt('result.retry')}
          </TryAgainButton>
          {/* ENH-0054: no own "Back to the start page" here. The host's "Back to menu" is the
              only leave button and asks "Leave this round?" (round still in progress). */}
        </div>
      </section>
    );
  }

  if (phase.name === 'done') {
    const data: Partial<FractionData> = phase.progress.data ?? {};
    const after = clampFractionLevel(phase.progress.level);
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
      <section className="fb fb-result" data-testid="fraction-bakery" data-locale={locale}>
        <div className="fb-result__head">
          <div className="fb-result__mascot">
            <Mascot mood={mood} size="m" />
          </div>
          <div className="fb-result__intro">
            <h2 className="fb-result__title" ref={resultRef} tabIndex={-1}>
              {tt('result.title', { correct: phase.correct, total: ROUND_LENGTH })}
            </h2>
            <p className="fb-result__otto" data-testid="fb-otto-line" data-mood={mood}>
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
        <p className="fb-result__xp" data-testid="fb-xp">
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
          <p className="fb-result__level" data-testid="fb-level-line">
            {line}
          </p>
        ) : null}
        {sameAsLevelLine ? null : (
          <p className="fb-result__goal" data-testid="fb-goal">
            {goalLine(tt, nextGoal(after, data.goodRounds ?? 0, MAX_LEVEL))}
          </p>
        )}
        <div className="fb-actions">
          <button type="button" className="fb-button" onClick={exit}>
            {tt('result.home')}
          </button>
          <button type="button" className="fb-button fb-button--secondary" onClick={playAgain}>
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
  const ottoLine = wasRight ? otto.line : tt('otto.look');
  let nextLabel = tt(isLast ? 'finish' : 'next');
  if (showWhy) nextLabel = tt('why.gotIt');
  // BUG-0022: "Got it" sits in the flow right after the explanation (never sticky); "Next" after
  // a right answer stays below the answers.
  const nextButton = (
    <button
      type="button"
      className={`fb-button fb-next${showWhy ? ' fb-next--got-it game-got-it' : ''}`}
      ref={nextRef}
      onClick={next}
    >
      {nextLabel}
    </button>
  );

  return (
    <section className="fb" data-testid="fraction-bakery" data-locale={locale}>
      <div className="fb-meta">
        <span className="fb-badge">{tt('level', { level })}</span>
        <span data-testid="fb-progress">
          {tt('progress', { n: index + 1, total: questions.length })}
        </span>
      </div>
      <div
        className="fb-question"
        ref={questionRef}
        tabIndex={-1}
        data-testid="fb-question"
        data-kind={question.kind}
        data-question={questionKey(question)}
      >
        <QuestionView q={question} t={tt} locale={locale} />
      </div>
      <div className="fb-feedback-slot" role="status" aria-live="polite">
        {picked !== null ? (
          <p
            className={`fb-feedback fb-feedback--${wasRight ? 'right' : 'wrong'}`}
            data-testid="fb-feedback"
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
            <FractionExplanation question={question} chosen={picked} t={tt} locale={locale} />
          </WhyRegion>
        ) : null}
      </div>
      {showWhy ? nextButton : null}
      <div
        className={`fb-options fb-options--${question.kind}${question.kind === 'equiv' ? ` fb-options--equiv-${question.blank}` : ''}`}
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
              className={`fb-option${state ? ` fb-option--${state}` : ''}`}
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
    <svg className="fb-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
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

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
import type { AppComponentProps, AppProgress } from '../../types';
import { sameTime, toMinuteOfHalfDay, type ClockTime } from '../logic/clock';
import { isRushed, type LevelNote } from '../logic/levels';
import { digitalInWords, digitalTime, faceTime, partOfDay } from '../logic/digital';
import { makeMatchRound } from '../logic/match';
import { makeSetRound, minuteStep } from '../logic/set';
import { clampLevel, makeRound, ROUND_LENGTH, seededRng, type Question } from '../logic/questions';
import { currentRun, MAX_STARS, STREAK_FROM } from '../logic/scoring';
import { nextGoal, type NextGoal } from '../logic/summary';
import type { TrickyTime } from '../logic/tricky';
import { timeInWords } from '../logic/wording';
import {
  TELL_TIME_MODES,
  type TellTimeData,
  type TellTimeMode,
  type TellTimeResult,
} from '../server';
import { AnalogClock } from './AnalogClock';
import { Explanation } from './Explanation';
import { FeedbackIcon } from './FeedbackIcon';
import { SetClock } from './SetClock';
import './tell-time.css';

/** ENH-0027: on the result screen Otto cheers from this many right answers; below it he helps. */
export const ROUND_CHEER_FROM = 8;

/**
 * Otto's mood on the result screen (ENH-0027): cheer for 8 or more right, else his kind "help".
 * 0 stars (e.g. answers too fast to count) is never a cheer, so mood and line agree.
 */
export function resultMood(correct: number, stars: number | null): MascotMood {
  return correct >= ROUND_CHEER_FROM && stars !== 0 ? 'cheer' : 'help';
}

type Answer = TellTimeResult['answers'][number];

type Phase =
  /** Choose a mode (ENH-0011, ENH-0019). No round is in progress here. */
  | { name: 'pick' }
  | { name: 'play' }
  | { name: 'saving' }
  | { name: 'error' }
  | {
      name: 'done';
      correct: number;
      xpAwarded: number;
      /** The level before the round. */
      before: number;
      /** What the server decided (level, tricky times, result-screen fields). */
      progress: AppProgress<TellTimeData>;
      /** This round's wrong times, for when the server's data has none (older server). */
      wrong: ClockTime[];
    };

const MAX_MS = 600_000;

/** Milliseconds since `start`, whole and capped (what the result schema accepts). */
function elapsedSince(start: number): number {
  return Math.min(MAX_MS, Math.max(0, Math.round(Date.now() - start)));
}

/** Stored data from the server is trusted for shape, but read defensively. */
function trickyOf(data: Partial<TellTimeData> | null | undefined): TrickyTime[] {
  return Array.isArray(data?.tricky) ? data.tricky : [];
}

const MAKE_ROUND: Record<TellTimeMode, typeof makeRound> = {
  'read-clock': makeRound,
  'match-clock': makeMatchRound,
  'set-clock': makeSetRound,
};

function newRound(
  progress: AppProgress<TellTimeData>,
  mode: TellTimeMode,
  seed = Date.now(),
): Question[] {
  const rounds = typeof progress.data?.rounds === 'number' ? progress.data.rounds : 0;
  return MAKE_ROUND[mode](
    clampLevel(progress.level),
    seededRng(seed),
    trickyOf(progress.data),
    rounds + 1,
  );
}

/** i18n key part for each mode (`mode.readClock`, `mode.matchClock`, `mode.setClock`). */
const MODE_KEY: Record<TellTimeMode, string> = {
  'read-clock': 'readClock',
  'match-clock': 'matchClock',
  'set-clock': 'setClock',
};

/** "3:05": the digital time next to the words on the result screen. */
const digits = (t: ClockTime) => `${t.h}:${String(t.m).padStart(2, '0')}`;

/** "What's next" (ENH-0012) under the level badge, by the ENH-0032 rules. */
function goalLine(
  tt: (key: string, options?: Record<string, unknown>) => string,
  goal: NextGoal,
): string {
  if (goal.kind === 'top') return tt('goal.top');
  return tt(`goal.${goal.kind}`, { level: goal.level, good: goal.good });
}

/** The result-screen level line (ENH-0032), from what the server decided. */
function levelLine(
  tt: (key: string, options?: Record<string, unknown>) => string,
  note: LevelNote | null | undefined,
  before: number,
  level: number,
): string | null {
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
      // A server without level notes: only say something when the level went up.
      return level > before ? tt('result.levelUp', { level }) : null;
  }
}

/**
 * "Tell the time" (ENH-0010): a round of 10 questions. Each shows an analog clock and 4 big
 * answer buttons. After an answer the right one is marked green with a check and a wrong pick
 * red with a cross, plus a text line (never colour alone). After a wrong pick the clock labels
 * its hands and "How to read it" explains the time (ENH-0013); the kid moves on with "Got it",
 * otherwise with Next. After the last question the round goes to the server, which decides the
 * score, XP, level and tricky times.
 *
 * ENH-0032: up to 3 of the kid's tricky times are mixed in, tagged "Let's try this one again";
 * the second rushed wrong answer in a round shows a "Take your time" nudge once; the result
 * screen shows the level line, "Let's practise these again" and "You learned N tricky times!".
 *
 * ENH-0012: "3 in a row!" next to the feedback; the result screen shows the server's stars,
 * the XP with the streak bonus, the level badge with total XP and "what's next".
 *
 * ENH-0011: the game starts on a mode picker, "Read the clock" (above) or "Match the clock": a
 * digital time (15:45 from level 4) and 4 analog clocks, named "Clock 1".."Clock 4", to pick
 * from. Feedback, Otto, sounds, the explanation and the result are the same in both modes; a
 * 24-hour time adds the part of the day and one "15 is 3 in the afternoon" line. "Play again"
 * keeps the mode.
 *
 * ENH-0019: the third mode, "Set the clock", shows a time in words or digital; the kid sets the
 * hands (`SetClock`) and presses "Check". Everything around it is the same as in the other modes.
 *
 * ENH-0027: Otto reacts to every answer with a small picture and a short line inside the live
 * region, under the feedback line: "cheer" when right, a gentle "help" when not. After a wrong
 * answer he sits in that row above "How to read it" rather than in `Explanation`'s mascot slot,
 * so the explanation keeps its full width on a 320 px phone. On the result screen he sits next
 * to the title: "cheer" for 8 or more right, else "help" with an encouraging line.
 */
export default function TellTimeApp({
  locale,
  progress,
  submitResult,
  exit,
  setRoundInProgress,
}: AppComponentProps<TellTimeData>) {
  const { t } = useTranslation('app.tell-time' as never);
  const tt = t as unknown as (key: string, options?: Record<string, unknown>) => string;
  const { t: tm } = useTranslation('mascot');

  // The latest progress: the prop, then what the server sent back after each round.
  const [current, setCurrent] = useState(progress);
  const [mode, setMode] = useState<TellTimeMode>('read-clock');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [picked, setPicked] = useState<ClockTime | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: 'pick' });
  /** The question that shows the "Take your time" nudge (the 2nd rushed wrong answer). */
  const [nudgeAt, setNudgeAt] = useState<number | null>(null);
  const shownAt = useRef(0);
  const questionRef = useRef<HTMLParagraphElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const clockRef = useRef<HTMLDivElement>(null);
  const whyRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // Undefined only on the mode picker, before the first round.
  const question = questions[index] as Question | undefined;
  const level = clampLevel(current.level);
  const isLast = index === questions.length - 1;
  const pickedWrong = picked !== null && question !== undefined && !sameTime(picked, question.time);
  // ENH-0027: Otto's mood and line for this answer (the line varies with the question).
  const otto = useMascotReaction(!pickedWrong, index);

  // Keyboard and screen-reader users: after an answer go to Next; on a new question go to it.
  // After a wrong answer focus goes to "How to read it" with the clock with the labelled hands
  // kept in view (BUG-0012); "Got it" follows the explanation and is the next Tab stop (BUG-0022).
  useAnswerFocus(picked !== null, !pickedWrong, nextRef, whyRef, clockRef);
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

  function choose(option: ClockTime) {
    if (picked || !question) return;
    const ms = elapsedSince(shownAt.current);
    const answer = { h: question.time.h, m: question.time.m, chosen: option, ms };
    const all = [...answers, answer];
    const rushedWrong = (a: Answer) => !sameTime(a, a.chosen) && isRushed(a.ms);
    if (rushedWrong(answer) && all.filter(rushedWrong).length === 2) setNudgeAt(index);
    setPicked(option);
    setAnswers(all);
  }

  async function send(all: Answer[]) {
    setPhase({ name: 'saving' });
    try {
      const res = await submitResult({ mode, answers: all } satisfies TellTimeResult);
      const correct = all.filter((a) => sameTime(a, a.chosen)).length;
      setPhase({
        name: 'done',
        correct,
        xpAwarded: res.xpAwarded,
        before: clampLevel(current.level),
        progress: res.progress,
        wrong: all.filter((a) => !sameTime(a, a.chosen)).map(({ h, m }) => ({ h, m })),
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

  /** Starts a round of `chosen` (the picker, and "Play again" with the same mode). */
  function start(chosen: TellTimeMode) {
    setMode(chosen);
    setQuestions(newRound(current, chosen));
    setIndex(0);
    setAnswers([]);
    setPicked(null);
    setNudgeAt(null);
    setPhase({ name: 'play' });
  }

  if (phase.name === 'pick' || !question) {
    return (
      <section className="tell-time tt-pick" data-testid="tell-time" data-locale={locale}>
        <div className="tt-meta">
          <span className="tt-badge" data-testid="tt-level">
            {tt('level', { level })}
          </span>
        </div>
        <h2 className="tt-pick__title">{tt('mode.title')}</h2>
        <div className="tt-modes">
          {TELL_TIME_MODES.map((m) => (
            <button
              key={m}
              type="button"
              className="tt-mode"
              data-testid={`tt-mode-${m}`}
              onClick={() => start(m)}
            >
              <ModeIcon mode={m} />
              <span>{tt(`mode.${MODE_KEY[m]}`)}</span>
            </button>
          ))}
        </div>
      </section>
    );
  }

  if (phase.name === 'saving') {
    return (
      <section className="tell-time" data-testid="tell-time" data-locale={locale}>
        <p aria-busy="true">{tt('result.saving')}</p>
      </section>
    );
  }

  if (phase.name === 'error') {
    return (
      <section className="tell-time" data-testid="tell-time" data-locale={locale}>
        <p className="error-message" role="alert">
          {tt('result.error')}
        </p>
        <div className="tt-actions">
          <TryAgainButton className="tt-button" onClick={() => void send(answers)}>
            {tt('result.retry')}
          </TryAgainButton>
          {/* ENH-0054: no own "Back to the start page" here. The host's "Back to menu" is the
              only leave button and asks "Leave this round?" (round still in progress). */}
        </div>
      </section>
    );
  }

  if (phase.name === 'done') {
    const data: Partial<TellTimeData> = phase.progress.data ?? {};
    const after = clampLevel(phase.progress.level);
    const line = levelLine(tt, data.lastNote, phase.before, after);
    const wrong = Array.isArray(data.lastWrong) ? data.lastWrong : phase.wrong;
    const learned = typeof data.lastLearned === 'number' ? data.lastLearned : 0;
    // ENH-0012: stars and the streak bonus come from the server (an older server has none).
    const stars = typeof data.lastStars === 'number' ? data.lastStars : null;
    const bonus = typeof data.lastBonus === 'number' ? data.lastBonus : 0;
    const goodRounds = typeof data.goodRounds === 'number' ? data.goodRounds : 0;
    // "What's next" is left out when ENH-0032's level line already says it: "One more like that
    // and you reach level N" (oneMore) and "You are on the top level" (top). One message, not two.
    const sameAsLevelLine = data.lastNote === 'oneMore' || data.lastNote === 'top';
    // ENH-0027: Otto next to the title. One encouraging line, not two: at 0 stars he says
    // ENH-0012's "Good practice! Try again?" instead of his own line.
    const mood = resultMood(phase.correct, stars);
    let ottoLine = tm(mood === 'cheer' ? 'game.roundCheer' : 'game.roundHelp');
    if (stars === 0) ottoLine = tt('result.tryAgain');
    return (
      <section className="tell-time tt-result" data-testid="tell-time" data-locale={locale}>
        <div className="tt-result__head">
          <div className="tt-result__mascot" data-slot="mascot">
            <Mascot mood={mood} size="m" />
          </div>
          <div className="tt-result__intro">
            <h2 className="tt-result__title" ref={resultRef} tabIndex={-1}>
              {tt('result.title', { correct: phase.correct, total: ROUND_LENGTH })}
            </h2>
            <p
              className="tt-result__otto"
              data-testid={stars === 0 ? 'tt-encourage' : 'tt-otto-line'}
              data-mood={mood}
            >
              {ottoLine}
            </p>
          </div>
        </div>
        {/* ENH-0037: after the title, before the stars. Old data without lastCounted: no line. */}
        <TooFastNote correct={data.last ?? 0} counted={data.lastCounted ?? data.last ?? 0} />
        {stars !== null ? (
          <StarRating
            stars={stars}
            max={MAX_STARS}
            label={tt('result.stars', { n: stars, max: MAX_STARS })}
          />
        ) : null}
        <p className="tt-result__xp" data-testid="tt-xp">
          {bonus > 0
            ? tt('result.xpBonus', { xp: phase.xpAwarded, bonus })
            : tt('result.xp', { xp: phase.xpAwarded })}
        </p>
        <LevelBadge
          className="tt-result__badge"
          level={tt('level', { level: after })}
          xp={tt('result.totalXp', { xp: phase.progress.xp })}
          animate={data.lastNote === 'up' || (!data.lastNote && after > phase.before)}
        />
        {line ? (
          <p
            className={`tt-result__level tt-result__level--${data.lastNote ?? 'up'}`}
            data-testid="tt-level-line"
          >
            {line}
          </p>
        ) : null}
        {sameAsLevelLine ? null : (
          <p className="tt-result__goal" data-testid="tt-goal">
            {goalLine(tt, nextGoal(after, goodRounds))}
          </p>
        )}
        {learned > 0 ? (
          <p className="tt-result__learned" data-testid="tt-learned">
            {tt('result.learned', { count: learned })}
          </p>
        ) : null}
        {wrong.length > 0 ? (
          <div className="tt-practise" data-testid="tt-practise">
            <h3 className="tt-practise__title">{tt('result.practise')}</h3>
            <ul className="tt-practise__list">
              {wrong.map((t) => (
                <li key={toMinuteOfHalfDay(t)}>
                  {tt('result.wrongTime', { words: timeInWords(t, locale), digits: digits(t) })}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="tt-actions">
          <button type="button" className="tt-button" onClick={exit}>
            {tt('result.home')}
          </button>
          <button
            type="button"
            className="tt-button tt-button--secondary"
            onClick={() => start(mode)}
          >
            {tt('result.again')}
          </button>
        </div>
      </section>
    );
  }

  const wasRight = picked ? sameTime(picked, question.time) : false;
  const match = mode === 'match-clock';
  const set = mode === 'set-clock';
  // The time in words, with the part of the day for a 24-hour time (Match and Set the clock:
  // "quarter to four in the afternoon", ENH-0011).
  const correctWords = digitalInWords(question.time, locale);
  // ENH-0012: "3 in a row!" from the 3rd right answer in a row (same rule as the server's bonus).
  const run = picked ? currentRun(answers) : 0;
  const showStreak = wasRight && run >= STREAK_FROM;
  // Only after a wrong pick, so the explanation never gives the answer away (ENH-0013).
  const showWhy = picked !== null && !wasRight;
  let nextLabel = tt(isLast ? 'finish' : 'next');
  if (showWhy) nextLabel = tt('why.gotIt');
  const handLabels = { hour: tt('clock.hourHand'), minute: tt('clock.minuteHand') };
  const face = faceTime(question.time);

  let feedbackText: string;
  if (match || set) {
    const says = tt('match.says', { digits: digitalTime(question.time), time: correctWords });
    feedbackText = `${tt(wasRight ? 'feedback.right' : 'feedback.wrong')} ${says}`;
  } else {
    feedbackText = wasRight
      ? tt('feedback.right')
      : `${tt('feedback.wrong')} ${tt('feedback.answer', { time: correctWords })}`;
  }

  // The live region: feedback, Otto, the nudge and "How to read it". The same for every mode, so
  // Otto (ENH-0027) and his sounds (ENH-0030) work in all of them.
  const feedback = (
    <div className="tt-feedback-slot" role="status" aria-live="polite">
      {picked ? (
        <p
          className={`tt-feedback tt-feedback--${wasRight ? 'right' : 'wrong'}`}
          data-testid="tt-feedback"
        >
          <FeedbackIcon right={wasRight} />
          <span>{feedbackText}</span>
          {showStreak ? (
            <StreakCounter className="tt-streak" count={run} label={tt('streak', { n: run })} />
          ) : null}
        </p>
      ) : null}
      {/* ENH-0027: Otto cheers or helps, his line read once with the feedback above. */}
      {picked ? <GameMascot mood={otto.mood}>{otto.line}</GameMascot> : null}
      {picked && nudgeAt === index ? (
        <p className="tt-nudge" data-testid="tt-nudge">
          {tt('feedback.nudge')}
        </p>
      ) : null}
      {showWhy ? (
        <WhyRegion ref={whyRef} label={tt('why.title')}>
          <Explanation time={face} locale={locale} t={tt} />
          {/* ENH-0011: "15 is 3 in the afternoon (15 - 12 = 3)" after a wrong 24-hour time. */}
          {question.time.h >= 13 ? (
            <p className="tt-why__hour24" data-testid="tt-hour24">
              {tt('match.hour24', {
                h24: question.time.h,
                h12: face.h,
                part: partOfDay(question.time.h, locale),
              })}
            </p>
          ) : null}
        </WhyRegion>
      ) : null}
    </div>
  );

  // BUG-0022: "Got it" sits in the flow right after the explanation (never sticky); "Next" after
  // a right answer stays below the answers.
  const nextButton = (
    <button
      type="button"
      className={`tt-button tt-next${showWhy ? ' tt-next--got-it game-got-it' : ''}`}
      ref={nextRef}
      onClick={next}
    >
      {nextLabel}
    </button>
  );
  const feedbackAndGotIt = (
    <>
      {feedback}
      {showWhy ? nextButton : null}
    </>
  );

  let prompt = 'question';
  if (match) prompt = 'match.question';
  if (set) prompt = 'set.question';

  return (
    <section
      className={`tell-time${match || set ? ' tt-match' : ''}`}
      data-testid="tell-time"
      data-locale={locale}
      data-mode={mode}
    >
      <div className="tt-meta">
        <span className="tt-badge">{tt('level', { level })}</span>
        <span data-testid="tt-progress">
          {tt('progress', { n: index + 1, total: questions.length })}
        </span>
      </div>
      <p className="tt-question" ref={questionRef} tabIndex={-1}>
        {tt(prompt)}
      </p>
      {question.retry ? (
        <p className="tt-retry" data-testid="tt-retry">
          <RetryIcon />
          <span>{tt('retry')}</span>
        </p>
      ) : null}
      {set ? (
        <>
          <SetClock
            key={index}
            time={question.time}
            show={question.show ?? 'digital'}
            step={minuteStep(level)}
            answer={picked}
            handLabels={handLabels}
            clockRef={clockRef}
            onCheck={choose}
            locale={locale}
            t={tt}
          />
          {feedbackAndGotIt}
        </>
      ) : null}
      {match ? (
        <>
          <p className="tt-digital" data-testid="tt-digital">
            {digitalTime(question.time)}
          </p>
          {/* After a wrong pick the 4 clocks are scrolled into view (BUG-0012), the right one
              with its hands labelled, and the explanation follows right under them. */}
          <div className="tt-clocks" role="group" aria-label={tt('match.options')} ref={clockRef}>
            {question.options.map((option, n) => {
              const isCorrect = sameTime(option, question.time);
              const isPicked = picked !== null && sameTime(option, picked);
              let state = '';
              if (picked && isCorrect) state = 'right';
              else if (isPicked) state = 'wrong';
              return (
                <button
                  key={toMinuteOfHalfDay(option)}
                  type="button"
                  className={`tt-clock-option${state ? ` tt-clock-option--${state}` : ''}`}
                  data-state={state || undefined}
                  disabled={picked !== null}
                  onClick={() => choose(option)}
                >
                  <AnalogClock
                    time={option}
                    className="tt-clock--small"
                    highlight={showWhy && isCorrect ? handLabels : undefined}
                  />
                  <span className="tt-clock-option__name">
                    {tt('match.clockName', { n: n + 1 })}
                  </span>
                  {state ? (
                    <span className="tt-clock-option__tag" data-testid="tt-clock-tag">
                      <FeedbackIcon right={state === 'right'} />
                      <span>{tt(state === 'right' ? 'match.rightTag' : 'match.wrongTag')}</span>
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          {feedbackAndGotIt}
        </>
      ) : null}
      {mode === 'read-clock' ? (
        <>
          <div className="tt-clock-wrap" ref={clockRef}>
            <AnalogClock
              time={question.time}
              label={tt('clock.label')}
              highlight={showWhy ? handLabels : undefined}
            />
          </div>
          {/* Right under the clock (BUG-0012): the explanation sits next to the hands it explains. */}
          {feedbackAndGotIt}
          <div className="tt-options" role="group" aria-label={tt('options')}>
            {question.options.map((option) => {
              const isCorrect = sameTime(option, question.time);
              const isPicked = picked !== null && sameTime(option, picked);
              let state = '';
              if (picked && isCorrect) state = 'right';
              else if (isPicked) state = 'wrong';
              return (
                <button
                  key={toMinuteOfHalfDay(option)}
                  type="button"
                  className={`tt-option${state ? ` tt-option--${state}` : ''}`}
                  data-state={state || undefined}
                  disabled={picked !== null}
                  onClick={() => choose(option)}
                >
                  {state ? <FeedbackIcon right={state === 'right'} /> : null}
                  <span>{timeInWords(option, locale)}</span>
                </button>
              );
            })}
          </div>
        </>
      ) : null}
      {picked && !showWhy ? nextButton : null}
    </section>
  );
}

/** A small picture on each mode button: an analog face, digits, or a hand that turns. Decorative. */
function ModeIcon({ mode }: { mode: TellTimeMode }) {
  return (
    <svg className="tt-mode__icon" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      {mode === 'read-clock' ? (
        <>
          <circle cx="24" cy="24" r="21" fill="#fffbeb" stroke="#f59e0b" strokeWidth="4" />
          <path
            d="M24 24V12M24 24l8 5"
            fill="none"
            stroke="#4338ca"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </>
      ) : null}
      {mode === 'match-clock' ? (
        <>
          <rect x="3" y="11" width="42" height="26" rx="6" fill="#1e293b" />
          <text
            x="24"
            y="25"
            textAnchor="middle"
            dominantBaseline="central"
            fontSize="15"
            fontWeight="700"
            fill="#fde047"
          >
            15:45
          </text>
        </>
      ) : null}
      {mode === 'set-clock' ? (
        <>
          <circle cx="24" cy="24" r="21" fill="#fffbeb" stroke="#0d9488" strokeWidth="4" />
          <path
            d="M24 24V11M24 24h9"
            fill="none"
            stroke="#4338ca"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M30 12.5a13 13 0 0 1 5.5 5M36.5 12.5v5.5H31"
            fill="none"
            stroke="#be185d"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : null}
    </svg>
  );
}

/** Two round arrows next to "Let's try this one again". Decorative: the text says it. */
function RetryIcon() {
  return (
    <svg className="tt-retry__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M20 12a8 8 0 0 1-14.3 4.9M4 12a8 8 0 0 1 14.3-4.9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path d="M19 3v5h-5M5 21v-5h5" fill="none" stroke="currentColor" strokeWidth="2.6" />
    </svg>
  );
}

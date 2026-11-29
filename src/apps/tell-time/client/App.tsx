import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { AppComponentProps } from '../../types';
import { sameTime, toMinuteOfHalfDay, type ClockTime } from '../logic/clock';
import { clampLevel, makeRound, ROUND_LENGTH, seededRng, type Question } from '../logic/questions';
import { timeInWords } from '../logic/wording';
import type { TellTimeData, TellTimeResult } from '../server';
import { AnalogClock } from './AnalogClock';
import { Explanation } from './Explanation';
import './tell-time.css';

/**
 * Mascot hook for the wrong-answer explanation. ENH-0027 puts Otto here (decorative, e.g. an
 * encouraging mood). Nothing is shown while it is null.
 */
const EXPLANATION_MASCOT: ReactNode = null;

type Answer = TellTimeResult['answers'][number];

type Phase =
  | { name: 'play' }
  | { name: 'saving' }
  | { name: 'error' }
  | { name: 'done'; correct: number; xpAwarded: number; levelUp: number | null };

const MAX_MS = 600_000;

/** Milliseconds since `start`, whole and capped (what the result schema accepts). */
function elapsedSince(start: number): number {
  return Math.min(MAX_MS, Math.max(0, Math.round(Date.now() - start)));
}

function newRound(level: number, seed = Date.now()): Question[] {
  return makeRound(clampLevel(level), seededRng(seed));
}

/**
 * "Tell the time" (ENH-0010, sprint-1 prototype): a round of 10 questions. Each shows an analog
 * clock and 4 big answer buttons. After an answer the right one is marked green with a check and
 * a wrong pick red with a cross, plus a text line (never colour alone). After a wrong pick the
 * clock labels its hands and "How to read it" explains the time (ENH-0013); the kid moves on
 * with "Got it", otherwise with Next. After the last question the round goes to the server,
 * which decides the score and XP.
 */
export default function TellTimeApp({
  locale,
  progress,
  submitResult,
  exit,
}: AppComponentProps<TellTimeData>) {
  const { t } = useTranslation('app.tell-time' as never);
  const tt = t as unknown as (key: string, options?: Record<string, unknown>) => string;

  const [questions, setQuestions] = useState(() => newRound(progress.level));
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [picked, setPicked] = useState<ClockTime | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: 'play' });
  const shownAt = useRef(0);
  const questionRef = useRef<HTMLParagraphElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  const question = questions[index]!;
  const level = clampLevel(progress.level);
  const isLast = index === questions.length - 1;

  // Keyboard and screen-reader users: after an answer go to Next; on a new question go to it.
  useEffect(() => {
    if (picked) nextRef.current?.focus();
  }, [picked]);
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

  function choose(option: ClockTime) {
    if (picked) return;
    const ms = elapsedSince(shownAt.current);
    setPicked(option);
    setAnswers((prev) => [...prev, { h: question.time.h, m: question.time.m, chosen: option, ms }]);
  }

  async function send(all: Answer[]) {
    setPhase({ name: 'saving' });
    try {
      const res = await submitResult({ answers: all } satisfies TellTimeResult);
      const correct = all.filter((a) => sameTime(a, a.chosen)).length;
      const newLevel = res.progress.level;
      setPhase({
        name: 'done',
        correct,
        xpAwarded: res.xpAwarded,
        levelUp: newLevel > progress.level ? newLevel : null,
      });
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
    setQuestions(newRound(progress.level));
    setIndex(0);
    setAnswers([]);
    setPicked(null);
    setPhase({ name: 'play' });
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
          <button type="button" className="tt-button" onClick={() => void send(answers)}>
            {tt('result.retry')}
          </button>
          <button type="button" className="tt-button tt-button--secondary" onClick={exit}>
            {tt('result.home')}
          </button>
        </div>
      </section>
    );
  }

  if (phase.name === 'done') {
    return (
      <section className="tell-time tt-result" data-testid="tell-time" data-locale={locale}>
        <StarArt />
        <h2 className="tt-result__title" ref={resultRef} tabIndex={-1}>
          {tt('result.title', { correct: phase.correct, total: ROUND_LENGTH })}
        </h2>
        <p className="tt-result__xp">{tt('result.xp', { xp: phase.xpAwarded })}</p>
        {phase.levelUp !== null ? (
          <p className="tt-result__level-up">{tt('result.levelUp', { level: phase.levelUp })}</p>
        ) : null}
        <div className="tt-actions">
          <button type="button" className="tt-button" onClick={exit}>
            {tt('result.home')}
          </button>
          <button type="button" className="tt-button tt-button--secondary" onClick={playAgain}>
            {tt('result.again')}
          </button>
        </div>
      </section>
    );
  }

  const wasRight = picked ? sameTime(picked, question.time) : false;
  const correctWords = timeInWords(question.time, locale);
  // Only after a wrong pick, so the explanation never gives the answer away (ENH-0013).
  const showWhy = picked !== null && !wasRight;
  let nextLabel = tt(isLast ? 'finish' : 'next');
  if (showWhy) nextLabel = tt('why.gotIt');

  return (
    <section className="tell-time" data-testid="tell-time" data-locale={locale}>
      <div className="tt-meta">
        <span className="tt-badge">{tt('level', { level })}</span>
        <span data-testid="tt-progress">
          {tt('progress', { n: index + 1, total: questions.length })}
        </span>
      </div>
      <p className="tt-question" ref={questionRef} tabIndex={-1}>
        {tt('question')}
      </p>
      <AnalogClock
        time={question.time}
        label={tt('clock.label')}
        highlight={
          showWhy ? { hour: tt('clock.hourHand'), minute: tt('clock.minuteHand') } : undefined
        }
      />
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
      <div className="tt-feedback-slot" role="status" aria-live="polite">
        {picked ? (
          <p
            className={`tt-feedback tt-feedback--${wasRight ? 'right' : 'wrong'}`}
            data-testid="tt-feedback"
          >
            <FeedbackIcon right={wasRight} />
            <span>
              {wasRight ? (
                tt('feedback.right')
              ) : (
                <>
                  {tt('feedback.wrong')} {tt('feedback.answer', { time: correctWords })}
                </>
              )}
            </span>
          </p>
        ) : null}
        {showWhy ? (
          <Explanation time={question.time} locale={locale} t={tt} mascot={EXPLANATION_MASCOT} />
        ) : null}
      </div>
      {picked ? (
        <button
          type="button"
          className={`tt-button tt-next${showWhy ? ' tt-next--got-it' : ''}`}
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
    <svg className="tt-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="11" fill={right ? '#15803d' : '#b91c1c'} />
      {right ? (
        <path
          d="M6.5 12.5l3.5 3.5 7.5-8"
          fill="none"
          stroke="#fff"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M8 8l8 8M16 8l-8 8"
          fill="none"
          stroke="#fff"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

/** Decorative stars for the result screen. */
function StarArt() {
  return (
    <svg className="tt-result__art" viewBox="0 0 120 48" aria-hidden="true" focusable="false">
      <path d="M60 4l6 13 14 2-10 10 2 14-12-7-12 7 2-14-10-10 14-2z" fill="#f59e0b" />
      <path
        d="M22 18l3.5 7 7.5 1-5.5 5.5 1.3 7.5-6.8-3.6-6.8 3.6 1.3-7.5L11 26l7.5-1z"
        fill="#ec4899"
      />
      <path
        d="M98 18l3.5 7 7.5 1-5.5 5.5 1.3 7.5-6.8-3.6-6.8 3.6 1.3-7.5L87 26l7.5-1z"
        fill="#14b8a6"
      />
    </svg>
  );
}

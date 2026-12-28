import { useEffect, useRef, useState, type Ref } from 'react';
import type { Locale } from '../../types';
import { handAngles, sameTime, type ClockTime } from '../logic/clock';
import { digitalTime, faceTime } from '../logic/digital';
import {
  handFromPoint,
  minuteMark,
  startTime,
  stepHour,
  stepMinute,
  type Hand,
} from '../logic/set';
import { timeInWords } from '../logic/wording';
import { AnalogClock, type HandLabels } from './AnalogClock';
import { FeedbackIcon } from './FeedbackIcon';

/**
 * How far out each hand can be grabbed (the face is 200 wide). The long hand's area reaches
 * beyond the short hand's, so both can be grabbed also when one lies on top of the other.
 */
const REACH: Record<Hand, number> = { hour: 46, minute: 92 };

type Translate = (key: string, options?: Record<string, unknown>) => string;

export interface SetClockProps {
  /** The time asked (h 0..23). */
  time: ClockTime;
  show: 'words' | 'digital';
  /** Minutes per press and per drag step: 5, or 1 on level 5. */
  step: number;
  /** The clock the kid checked, or null while the hands can still be set. */
  answer: ClockTime | null;
  /** Words on the right clock's hands after a wrong answer, as in the other modes. */
  handLabels: HandLabels;
  clockRef: Ref<HTMLDivElement>;
  onCheck: (time: ClockTime) => void;
  locale: Locale;
  t: Translate;
}

/**
 * "Set the clock" (ENH-0019): the time to set, a clock, four buttons that move the hands, and
 * "Check". Dragging a hand is an extra; the buttons do everything, by touch and by keyboard.
 *
 * After each change a polite live region says where the hands point ("Short hand: 3. Long hand:
 * 9."), never the time. The hands jump, for everyone: turning back from 55 to 0 would otherwise
 * spin the long way round, and nothing needs switching off for reduced motion.
 *
 * After a wrong answer the kid's clock and the right clock are shown next to each other, each
 * with its own text label. Mount it with a new `key` per question: that resets the hands.
 */
export function SetClock({
  time,
  show,
  step,
  answer,
  handLabels,
  clockRef,
  onCheck,
  locale,
  t,
}: SetClockProps) {
  const [hands, setHands] = useState(() => startTime(time));
  const face = faceTime(time);
  const mark = minuteMark(hands.m);
  const position = t(mark.marks > 0 ? 'set.handsPast' : 'set.hands', {
    hour: hands.h,
    minute: mark.number,
    count: mark.marks,
  });

  const asked =
    show === 'digital' ? (
      <p className="tt-digital" data-testid="tt-digital">
        {digitalTime(time)}
      </p>
    ) : (
      <p className="tt-words" data-testid="tt-words">
        {timeInWords(face, locale)}
      </p>
    );

  if (answer && !sameTime(answer, time)) {
    return (
      <>
        {asked}
        <div className="tt-clocks" ref={clockRef}>
          <ClockCard right={false} name={t('set.mine')} time={answer} />
          <ClockCard right name={t('set.right')} time={face} highlight={handLabels} />
        </div>
      </>
    );
  }

  return (
    <>
      {asked}
      <div className="tt-clock-wrap" ref={clockRef}>
        <AnalogClock time={hands} label={t('clock.label')} className="tt-clock--set">
          {answer ? null : (
            <>
              <DragArea hand="minute" time={hands} step={step} onChange={setHands} />
              <DragArea hand="hour" time={hands} step={step} onChange={setHands} />
            </>
          )}
        </AnalogClock>
      </div>
      <p className="tt-sr-only" aria-live="polite" data-testid="tt-hands">
        {position}
      </p>
      {answer ? null : (
        <>
          <div className="tt-set">
            <div className="tt-set__hand tt-set__hand--hour">
              <span className="tt-set__name">{t('set.hour')}</span>
              <StepButton
                sign="minus"
                name={t('set.hourBack')}
                onClick={() => setHands((now) => stepHour(now, -1))}
              />
              <StepButton
                sign="plus"
                name={t('set.hourForward')}
                onClick={() => setHands((now) => stepHour(now, 1))}
              />
            </div>
            <div className="tt-set__hand tt-set__hand--minute">
              <span className="tt-set__name">{t('set.minutes')}</span>
              <StepButton
                sign="minus"
                name={t('set.minuteBack', { count: step })}
                onClick={() => setHands((now) => stepMinute(now, -step))}
              />
              <StepButton
                sign="plus"
                name={t('set.minuteForward', { count: step })}
                onClick={() => setHands((now) => stepMinute(now, step))}
              />
            </div>
          </div>
          <button type="button" className="tt-button tt-check" onClick={() => onCheck(hands)}>
            {t('set.check')}
          </button>
        </>
      )}
    </>
  );
}

function StepButton({
  sign,
  name,
  onClick,
}: {
  sign: 'plus' | 'minus';
  name: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className="tt-step" aria-label={name} onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path
          d={sign === 'plus' ? 'M12 4v16M4 12h16' : 'M4 12h16'}
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
}

/** One of the two clocks after a wrong answer: a picture with its label (icon and text). */
function ClockCard({
  right,
  name,
  time,
  highlight,
}: {
  right: boolean;
  name: string;
  time: ClockTime;
  highlight?: HandLabels;
}) {
  const state = right ? 'right' : 'wrong';
  return (
    <div
      className={`tt-clock-option tt-clock-option--${state} tt-set-card`}
      data-state={state}
      data-testid="tt-set-card"
    >
      <AnalogClock time={time} className="tt-clock--small" highlight={highlight} />
      <span className="tt-clock-option__tag">
        <FeedbackIcon right={right} />
        <span>{name}</span>
      </span>
    </div>
  );
}

/**
 * An invisible area over a hand, at least 44 px wide on a 320 px phone, that turns a drag into a
 * time. Only a touch that starts here stops the page from scrolling, so a swipe that starts
 * anywhere else on the clock scrolls as normal. `touch-action: none` (CSS) is not enough: Chromium
 * ignores it on an invisible SVG line, so `touchstart` is cancelled too. React's own touch
 * listeners are passive and cannot do that.
 */
function DragArea({
  hand,
  time,
  step,
  onChange,
}: {
  hand: Hand;
  time: ClockTime;
  step: number;
  onChange: (update: (now: ClockTime) => ClockTime) => void;
}) {
  const pointer = useRef<number | null>(null);
  const line = useRef<SVGLineElement>(null);
  useEffect(() => {
    const el = line.current;
    const keepPage = (e: TouchEvent) => e.preventDefault();
    el?.addEventListener('touchstart', keepPage, { passive: false });
    return () => el?.removeEventListener('touchstart', keepPage);
  }, []);
  const stop = () => {
    pointer.current = null;
  };
  return (
    <line
      ref={line}
      className={`tt-drag tt-drag--${hand}`}
      x1={100}
      y1={100}
      x2={100}
      y2={100 - REACH[hand]}
      stroke="transparent"
      strokeWidth={42}
      transform={`rotate(${handAngles(time)[hand]} 100 100)`}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (pointer.current !== e.pointerId) return;
        const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
        const x = ((e.clientX - box.left) / box.width) * 200 - 100;
        const y = ((e.clientY - box.top) / box.height) * 200 - 100;
        onChange((now) => handFromPoint(hand, x, y, now, step));
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
    />
  );
}

import type { ReactNode } from 'react';
import { handAngles, type ClockTime } from '../logic/clock';

const CENTER = 100;
const NUMBER_RADIUS = 66;
/** One colour per quarter of the face, so the numbers are easy to tell apart. */
const NUMBER_COLOURS = ['#4338ca', '#be185d', '#0f766e', '#b45309'];

const HOUR_COLOUR = '#4338ca';
const MINUTE_COLOUR = '#0d9488';
const HOUR_TIP = 44;
const MINUTE_TIP = 70;

/** Words written on the hands when they are highlighted (ENH-0013), e.g. "hour" / "minutes". */
export interface HandLabels {
  hour: string;
  minute: string;
}

/**
 * A word written along a hand, in white on the hand's colour (a thick stroke behind the letters),
 * so it reads on any background. It never reads upside down: on the left half of the face the
 * letters turn the other way.
 */
function HandLabel({
  angle,
  centre,
  side = 0,
  text,
  colour,
  className,
}: {
  angle: number;
  /** Distance of the word's middle from the centre of the face. */
  centre: number;
  /** Shift sideways off the hand (clockwise is positive), used when the hands are close. */
  side?: number;
  text: string;
  colour: string;
  className: string;
}) {
  const x = CENTER + side;
  const y = CENTER - centre;
  const turn = angle % 360 < 180 ? -90 : 90;
  return (
    <g transform={`rotate(${angle} ${CENTER} ${CENTER})`} aria-hidden="true">
      <text
        className={`tt-clock__label ${className}`}
        x={x}
        y={y}
        textAnchor="middle"
        dominantBaseline="central"
        fill="#ffffff"
        stroke={colour}
        strokeWidth={6}
        strokeLinejoin="round"
        paintOrder="stroke"
        transform={`rotate(${turn} ${x} ${y})`}
      >
        {text}
      </text>
    </g>
  );
}

/**
 * When the hands are less than 50 degrees apart their words would overlap, so the hour word
 * moves beside its hand, on the side away from the minute hand. Otherwise it sits on the hand.
 */
export function hourLabelSide(hourAngle: number, minuteAngle: number): number {
  const diff = (((minuteAngle - hourAngle) % 360) + 360) % 360;
  if (diff < 50) return -14;
  if (diff > 310) return 14;
  return 0;
}

/**
 * A friendly SVG analog clock (ENH-0010): 12 numbers, a short thick hour hand that moves
 * proportionally between the hours, and a long thin minute hand.
 *
 * The accessible name is `label` ("Analog clock"). It never says the time, because reading the
 * time is the question. The hand angles are on `data-hour-angle` / `data-minute-angle` for tests.
 * Rotation uses the SVG `transform` attribute, never inline styles (CSP: style-src 'self').
 *
 * `highlight` (ENH-0013, after a wrong answer only): both hands get a glow and their word
 * ("hour", "minutes") written on them, so the hands are told apart by label as well as colour.
 *
 * Without `label` (ENH-0011, a clock inside an answer button) the picture is hidden from
 * assistive tech: the button carries the name ("Clock 1"), so there is no second, clashing name.
 */
export function AnalogClock({
  time,
  label,
  highlight,
  className = '',
  children,
}: {
  time: ClockTime;
  /** The accessible name, e.g. "Analog clock". Leave out when the clock sits inside a button. */
  label?: string;
  highlight?: HandLabels;
  className?: string;
  /** Drawn on top, in the 200 x 200 face: the drag areas of "Set the clock" (ENH-0019). */
  children?: ReactNode;
}) {
  const { hour, minute } = handAngles(time);
  const a11y =
    label === undefined
      ? ({ 'aria-hidden': true, focusable: false } as const)
      : ({ role: 'img', 'aria-label': label } as const);
  return (
    <svg
      className={`tt-clock${highlight ? ' tt-clock--highlight' : ''}${className ? ` ${className}` : ''}`}
      viewBox="0 0 200 200"
      {...a11y}
      data-hour-angle={hour}
      data-minute-angle={minute}
      data-highlight={highlight ? 'true' : undefined}
    >
      <circle cx={CENTER} cy={CENTER} r={96} fill="#f59e0b" />
      <circle cx={CENTER} cy={CENTER} r={88} fill="#fffbeb" />
      {Array.from({ length: 60 }, (_, i) => (
        <line
          key={`tick-${i}`}
          x1={CENTER}
          y1={i % 5 === 0 ? 14 : 16}
          x2={CENTER}
          y2={21}
          stroke={i % 5 === 0 ? '#92400e' : '#d6b98c'}
          strokeWidth={i % 5 === 0 ? 3 : 1.5}
          strokeLinecap="round"
          transform={`rotate(${i * 6} ${CENTER} ${CENTER})`}
        />
      ))}
      {Array.from({ length: 12 }, (_, i) => {
        const n = i + 1;
        const angle = (n * 30 * Math.PI) / 180;
        const x = CENTER + NUMBER_RADIUS * Math.sin(angle);
        const y = CENTER - NUMBER_RADIUS * Math.cos(angle);
        return (
          <text
            key={`n-${n}`}
            className="tt-clock__number"
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="central"
            fill={NUMBER_COLOURS[Math.floor((n % 12) / 3)]}
            aria-hidden="true"
          >
            {n}
          </text>
        );
      })}
      {highlight ? (
        <>
          <line
            className="tt-clock__glow tt-clock__glow--hour"
            x1={CENTER}
            y1={CENTER}
            x2={CENTER}
            y2={CENTER - HOUR_TIP}
            stroke="#fde047"
            strokeWidth={19}
            strokeLinecap="round"
            transform={`rotate(${hour} ${CENTER} ${CENTER})`}
          />
          <line
            className="tt-clock__glow tt-clock__glow--minute"
            x1={CENTER}
            y1={CENTER}
            x2={CENTER}
            y2={CENTER - (MINUTE_TIP - 14)}
            stroke="#fde047"
            strokeWidth={13}
            strokeLinecap="round"
            transform={`rotate(${minute} ${CENTER} ${CENTER})`}
          />
        </>
      ) : null}
      <line
        className="tt-clock__hour"
        x1={CENTER}
        y1={CENTER + 10}
        x2={CENTER}
        y2={CENTER - HOUR_TIP}
        stroke={HOUR_COLOUR}
        strokeWidth={9}
        strokeLinecap="round"
        transform={`rotate(${hour} ${CENTER} ${CENTER})`}
      />
      <line
        className="tt-clock__minute"
        x1={CENTER}
        y1={CENTER + 14}
        x2={CENTER}
        y2={CENTER - MINUTE_TIP}
        stroke={MINUTE_COLOUR}
        strokeWidth={5}
        strokeLinecap="round"
        transform={`rotate(${minute} ${CENTER} ${CENTER})`}
      />
      <circle cx={CENTER} cy={CENTER} r={7} fill="#be185d" />
      <circle cx={CENTER} cy={CENTER} r={2.5} fill="#fffbeb" />
      {highlight ? (
        <>
          <HandLabel
            angle={minute}
            centre={33}
            text={highlight.minute}
            colour={MINUTE_COLOUR}
            className="tt-clock__label--minute"
          />
          <HandLabel
            angle={hour}
            centre={24}
            side={hourLabelSide(hour, minute)}
            text={highlight.hour}
            colour={HOUR_COLOUR}
            className="tt-clock__label--hour"
          />
        </>
      ) : null}
      {children}
    </svg>
  );
}

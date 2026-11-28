import { handAngles, type ClockTime } from '../logic/clock';

const CENTER = 100;
const NUMBER_RADIUS = 66;
/** One colour per quarter of the face, so the numbers are easy to tell apart. */
const NUMBER_COLOURS = ['#4338ca', '#be185d', '#0f766e', '#b45309'];

/**
 * A friendly SVG analog clock (ENH-0010): 12 numbers, a short thick hour hand that moves
 * proportionally between the hours, and a long thin minute hand.
 *
 * The accessible name is `label` ("Analog clock"). It never says the time, because reading the
 * time is the question. The hand angles are on `data-hour-angle` / `data-minute-angle` for tests.
 * Rotation uses the SVG `transform` attribute, never inline styles (CSP: style-src 'self').
 */
export function AnalogClock({ time, label }: { time: ClockTime; label: string }) {
  const { hour, minute } = handAngles(time);
  return (
    <svg
      className="tt-clock"
      viewBox="0 0 200 200"
      role="img"
      aria-label={label}
      data-hour-angle={hour}
      data-minute-angle={minute}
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
      <line
        className="tt-clock__hour"
        x1={CENTER}
        y1={CENTER + 10}
        x2={CENTER}
        y2={CENTER - 44}
        stroke="#4338ca"
        strokeWidth={9}
        strokeLinecap="round"
        transform={`rotate(${hour} ${CENTER} ${CENTER})`}
      />
      <line
        className="tt-clock__minute"
        x1={CENTER}
        y1={CENTER + 14}
        x2={CENTER}
        y2={CENTER - 70}
        stroke="#0d9488"
        strokeWidth={5}
        strokeLinecap="round"
        transform={`rotate(${minute} ${CENTER} ${CENTER})`}
      />
      <circle cx={CENTER} cy={CENTER} r={7} fill="#be185d" />
      <circle cx={CENTER} cy={CENTER} r={2.5} fill="#fffbeb" />
    </svg>
  );
}

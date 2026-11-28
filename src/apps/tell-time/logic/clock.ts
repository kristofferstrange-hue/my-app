/**
 * Clock math for "Tell the time" (ENH-0010). Pure, no DOM.
 *
 * A time is `{ h, m }` on a 12-hour clock face: `h` is 1..12 (12 is the top of the face, so
 * 0:xx and 12:xx are both `h: 12`) and `m` is 0..59.
 */
export interface ClockTime {
  h: number;
  m: number;
}

export const MINUTES_PER_HALF_DAY = 12 * 60;

/** 1..12 for any whole number (0 -> 12, 13 -> 1, -1 -> 11). */
export function normalizeHour(h: number): number {
  const r = (((h - 1) % 12) + 12) % 12;
  return r + 1;
}

/** The hour after `h` on the clock face (12 -> 1). */
export function nextHour(h: number): number {
  return normalizeHour(h + 1);
}

/** Minutes after 12:00, 0..719. Same key for 0:xx and 12:xx. */
export function toMinuteOfHalfDay({ h, m }: ClockTime): number {
  return (normalizeHour(h) % 12) * 60 + m;
}

export function fromMinuteOfHalfDay(total: number): ClockTime {
  const t = ((total % MINUTES_PER_HALF_DAY) + MINUTES_PER_HALF_DAY) % MINUTES_PER_HALF_DAY;
  return { h: normalizeHour(Math.floor(t / 60)), m: t % 60 };
}

export function sameTime(a: ClockTime, b: ClockTime): boolean {
  return toMinuteOfHalfDay(a) === toMinuteOfHalfDay(b);
}

export function isValidTime(t: ClockTime): boolean {
  return (
    Number.isInteger(t.h) && Number.isInteger(t.m) && t.h >= 1 && t.h <= 12 && t.m >= 0 && t.m <= 59
  );
}

/**
 * Hand angles in degrees clockwise from 12. The hour hand moves proportionally: at 3:30 it is
 * halfway between 3 and 4 (105 degrees).
 */
export function handAngles({ h, m }: ClockTime): { hour: number; minute: number } {
  return { hour: (normalizeHour(h) % 12) * 30 + m * 0.5, minute: m * 6 };
}

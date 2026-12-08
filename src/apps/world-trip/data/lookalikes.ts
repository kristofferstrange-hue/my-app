/**
 * Countries that kids easily mix up (ENH-0045). Level 4 takes its wrong options from here
 * first, and a wrong pick inside one group gets the "easy to mix up" line. LU stays in its
 * group for the flags slice; it has no capital question, so it is never an option.
 */
export const LOOKALIKES: readonly (readonly string[])[] = [
  ['SK', 'SI'],
  ['LV', 'LT', 'EE'],
  ['AT', 'CH', 'DE'],
  ['RS', 'HR', 'BA', 'ME'],
  ['RO', 'MD', 'BG'],
  ['CZ', 'SK'],
  ['BE', 'NL', 'LU'],
  ['SE', 'NO', 'DK', 'FI'],
];

/** Every country that shares a group with `code` (not `code` itself), in table order. */
export function lookalikesOf(code: string): string[] {
  const out = new Set<string>();
  for (const group of LOOKALIKES) {
    if (group.includes(code)) for (const c of group) if (c !== code) out.add(c);
  }
  return [...out];
}

/** Whether `a` and `b` are different countries in the same look-alike group. */
export const areLookalikes = (a: string, b: string): boolean =>
  a !== b && LOOKALIKES.some((group) => group.includes(a) && group.includes(b));

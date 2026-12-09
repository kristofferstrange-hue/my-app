/*
 * Kept apart from `flags.ts` so the server and the round logic (in the main bundle via the app
 * registry) never pull in the flag drawings, which only the lazily loaded game chunk needs.
 */

/**
 * Flags that kids easily mix up (ENH-0050). Flag questions take their wrong options from here
 * first, so a round trains real discrimination (stripe order, colours, emblems).
 */
export const FLAG_LOOKALIKES: readonly (readonly string[])[] = [
  ['RO', 'AD', 'MD'],
  ['SK', 'SI', 'RU', 'RS'],
  ['RU', 'NL', 'LU', 'HR'],
  ['IE', 'IT', 'HU'],
  ['FR', 'NL', 'IT', 'RU'],
  ['MC', 'PL', 'AT'],
  ['AT', 'LV'],
  ['BE', 'DE'],
  ['NO', 'IS', 'DK', 'FI', 'SE'],
  ['DK', 'CH', 'GB'],
  ['HU', 'BG', 'LT', 'IT'],
  ['UA', 'SE'],
  ['AL', 'ME', 'MK'],
  ['SM', 'GR', 'EE', 'FI'],
  ['VA', 'UA', 'CY'],
  ['ES', 'PT', 'MT', 'LI'],
  ['BA', 'CZ', 'BY'],
];

/** Every country whose flag shares a group with `code` (not `code` itself), in table order. */
export function flagLookalikesOf(code: string): string[] {
  const out = new Set<string>();
  for (const group of FLAG_LOOKALIKES) {
    if (group.includes(code)) for (const c of group) if (c !== code) out.add(c);
  }
  return [...out];
}

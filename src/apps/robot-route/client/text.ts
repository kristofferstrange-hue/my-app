import type { Locale } from '../../types';
import type { Grid, Step } from '../logic/simulate';

/** The game's own `t`: keys of `app.robot-route`. */
export type T = (key: string, params?: Record<string, string | number>) => string;

const TAGS: Record<Locale, string> = { en: 'en-GB', nb: 'nb-NO', fr: 'fr-FR' };

/** `key.one` or `key.other` for `n`, by the rules of the language. */
export function plural(t: T, locale: Locale, key: string, n: number): string {
  const form = new Intl.PluralRules(TAGS[locale]).select(n) === 'one' ? 'one' : 'other';
  return t(`${key}.${form}`, { n });
}

/** "Step 3: Turn left" */
export const stepName = (t: T, n: number, step: Step): string =>
  t('step.named', { n, name: t(`step.${step}`) });

/** The grid in words, for screen readers: size, robot, flag, rocks. */
export function describeGrid(t: T, { size, start, goal, rocks }: Grid): string {
  const cell = (c: number) =>
    t('grid.cell', { row: Math.floor(c / size) + 1, col: (c % size) + 1 });
  return [
    t('grid.size', { size }),
    t('grid.robot', { cell: cell(start.cell), dir: t(`grid.dir.${start.dir}`) }),
    t('grid.flag', { cell: cell(goal) }),
    rocks.length > 0 ? t('grid.rocks', { cells: rocks.map(cell).join('; ') }) : t('grid.noRocks'),
  ].join(' ');
}

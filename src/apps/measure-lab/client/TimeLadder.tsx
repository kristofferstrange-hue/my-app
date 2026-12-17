import { TIME_LADDER, type Unit } from '../logic/units';
import type { T } from './format';

/**
 * The time ladder (ENH-0058): h -> min -> s, one rung per unit, every step down labelled
 * "x 60" (not x 100). The from and to rungs are lit and tagged; a mixed amount ("2 h 15 min")
 * lights both of its units.
 */
export function TimeLadder({ from, to, t }: { from: readonly Unit[]; to: readonly Unit[]; t: T }) {
  const last = TIME_LADDER.length - 1;
  return (
    <ol className="ml-ladder" aria-label={t('why.ladder')} data-testid="ml-ladder">
      {TIME_LADDER.map((unit, i) => {
        const lit = from.includes(unit) ? 'from' : to.includes(unit) ? 'to' : null;
        return (
          <li
            key={unit}
            className={`ml-rung${lit ? ` ml-rung--${lit}` : ''}`}
            data-testid="ml-step"
            data-unit={unit}
            data-lit={lit ?? undefined}
          >
            <span className="ml-step__unit">{t(`unit.${unit}`)}</span>
            {lit ? <span className="ml-step__tag">{t(`why.${lit}`)}</span> : null}
            {i < last ? (
              <span className="ml-step__times">{`${t('sign.times')}\u00a060`}</span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

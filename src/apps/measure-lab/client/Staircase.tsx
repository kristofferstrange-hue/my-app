import type { CSSProperties } from 'react';
import { STAIRCASES, type Dimension, type Unit } from '../logic/units';
import type { T } from './format';

type Lit = 'from' | 'to' | null;

/**
 * The unit staircase (ENH-0058): the units of one kind of measure from the biggest (top left)
 * down to the smallest, each step lower and further right, every step labelled "x 10". The
 * from and to steps are lit and tagged ("from", "to"), so colour is never the only signal.
 * Steps the game does not ask (hm, dam, hg, dag) are drawn faint, so every step really is x 10.
 *
 * Plain HTML (not SVG), so the labels grow with the kid's text size and wrap on a narrow phone.
 */
export function Staircase({
  dimension,
  from,
  to,
  t,
}: {
  dimension: Exclude<Dimension, 'time'>;
  from: readonly Unit[];
  to: readonly Unit[];
  t: T;
}) {
  const steps = STAIRCASES[dimension];
  const last = steps.length - 1;
  return (
    <ol className="ml-stairs" aria-label={t('why.stairs')} data-testid="ml-stairs">
      {steps.map((step, i) => {
        let lit: Lit = null;
        if (step.unit && from.includes(step.unit)) lit = 'from';
        else if (step.unit && to.includes(step.unit)) lit = 'to';
        const className = [
          'ml-step',
          step.unit ? '' : 'ml-step--minor',
          lit ? `ml-step--${lit}` : '',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <li
            key={step.label}
            className={className}
            style={{ '--ml-i': i, '--ml-n': Math.max(1, last) } as CSSProperties}
            data-testid="ml-step"
            data-unit={step.label}
            data-lit={lit ?? undefined}
          >
            <span className="ml-step__unit">{step.unit ? t(`unit.${step.unit}`) : step.label}</span>
            {lit ? <span className="ml-step__tag">{t(`why.${lit}`)}</span> : null}
            {i < last ? (
              <span className="ml-step__times">{`${t('sign.times')}\u00a010`}</span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

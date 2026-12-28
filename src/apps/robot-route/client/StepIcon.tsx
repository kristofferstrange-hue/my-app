import type { Step } from '../logic/simulate';

const PATHS: Record<Step, string> = {
  F: 'M12 21V4M5 11l7-7 7 7',
  L: 'M19 20v-6a5 5 0 0 0-5-5H4M9 4L4 9l5 5',
  R: 'M5 20v-6a5 5 0 0 1 5-5h10M15 4l5 5-5 5',
};

/** The arrow of one step. Decorative: the button it sits in is named in words. */
export function StepIcon({ step }: { step: Step }) {
  return (
    <svg className="rr-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d={PATHS[step]}
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AppComponentProps } from '../../../types';
import type { DemoCounterData } from '../server';

/**
 * TEST-ONLY fixture client (TASK-0007): shows the props an app receives and plays a fixed
 * "3 of 4 correct" round. Real apps follow the same pattern with their own namespace.
 * "Answer one" stands for answering a question: the round is then in progress until it is sent
 * (ENH-0053, `setRoundInProgress`).
 */
export default function DemoCounterApp({
  locale,
  progress,
  submitResult,
  exit,
  setRoundInProgress,
}: AppComponentProps<DemoCounterData>) {
  const { t } = useTranslation('app.demo-counter' as never);
  const tt = t as unknown as (key: string, options?: Record<string, unknown>) => string;
  const [awarded, setAwarded] = useState<number | null>(null);
  const [answered, setAnswered] = useState(0);

  useEffect(() => {
    setRoundInProgress(answered > 0);
  }, [answered, setRoundInProgress]);

  async function play() {
    const res = await submitResult({ total: 4, correct: 3 });
    setAwarded(res.xpAwarded);
    setAnswered(0);
  }

  return (
    <section data-testid="demo-counter" data-locale={locale}>
      <h2>{tt('title')}</h2>
      <p data-testid="demo-progress">
        {tt('progress', { xp: progress.xp, level: progress.level, rounds: progress.data.rounds })}
      </p>
      {awarded !== null ? <p>{tt('awarded', { xp: awarded })}</p> : null}
      <p data-testid="demo-answered">{answered}</p>
      <button type="button" onClick={() => setAnswered((n) => n + 1)}>
        {tt('answer')}
      </button>
      <button type="button" onClick={() => void play()}>
        {tt('play')}
      </button>
      <button type="button" onClick={exit}>
        {tt('exit')}
      </button>
    </section>
  );
}

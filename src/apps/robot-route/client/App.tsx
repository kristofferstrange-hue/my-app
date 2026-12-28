import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  LevelBadge,
  StarRating,
  TooFastNote,
  TryAgainButton,
} from '../../../client/components/game';
import { Mascot, type MascotMood } from '../../../client/components/mascot';
import { nextGoal, type LevelNote, type NextGoal } from '../../../shared/game/levels';
import { currentRun, MAX_STARS } from '../../../shared/game/scoring';
import type { AppComponentProps, AppProgress } from '../../types';
import {
  clampRobotLevel,
  makeRound,
  MAX_LEVEL,
  MAX_POINTS,
  ROUND_LENGTH,
  seededRng,
  type Puzzle,
} from '../logic/puzzles';
import {
  isSolved,
  pointsOf,
  type RobotData,
  type RobotPuzzleResult,
  type RobotResult,
} from '../server';
import { PuzzleView } from './PuzzleView';
import type { T } from './text';
import './robot-route.css';

/** On the result screen Otto cheers from this many route points; below it he helps. */
export const ROUND_CHEER_FROM = 8;

type Phase =
  | { name: 'play' }
  | { name: 'saving' }
  | { name: 'error' }
  | { name: 'done'; solved: number; xpAwarded: number; progress: AppProgress<RobotData> };

interface Round {
  level: number;
  puzzles: Puzzle[];
  /** Tells two rounds apart, so the first puzzle of a new round starts fresh. */
  seed: number;
}

function newRound(progress: AppProgress<RobotData>, seed = Date.now()): Round {
  const level = clampRobotLevel(progress.level);
  return { level, puzzles: makeRound(level, seededRng(seed)), seed };
}

function levelLine(t: T, note: LevelNote | null | undefined, level: number): string | null {
  switch (note) {
    case 'up':
      return t('result.levelUp', { level });
    case 'oneMore':
      return t('result.oneMore', { level: level + 1 });
    case 'top':
      return t('result.top');
    case 'down':
      return t('result.down', { what: t(`levelName.${level}`), level });
    case 'floor':
      return t('result.floor');
    case 'stay':
      return t('result.stay', { level });
    default:
      return null;
  }
}

function goalLine(t: T, goal: NextGoal): string {
  if (goal.kind === 'top') return t('goal.top');
  return t(`goal.${goal.kind}`, { level: goal.level, good: goal.good });
}

/**
 * "Robot route" (ENH-0062): a round of 5 puzzles. The kid builds a list of steps, presses Go and
 * watches the robot follow it, with up to 3 tries on each puzzle. Otto cheers or helps. The lists
 * go to the server, which runs them again on its own grids and decides points, XP and level.
 */
export default function RobotRouteApp({
  locale,
  progress,
  submitResult,
  exit,
  setRoundInProgress,
}: AppComponentProps<RobotData>) {
  const { t: translate } = useTranslation('app.robot-route' as never);
  const t = translate as unknown as T;
  const { t: tm } = useTranslation('mascot');

  const [current, setCurrent] = useState(progress);
  const [round, setRound] = useState(() => newRound(progress));
  const [results, setResults] = useState<RobotPuzzleResult[]>([]);
  const [started, setStarted] = useState(false);
  const [phase, setPhase] = useState<Phase>({ name: 'play' });
  const resultRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (phase.name === 'done') resultRef.current?.focus();
  }, [phase.name]);
  // ENH-0053: the host's "Back to menu" asks first once the robot has run, until it is saved.
  useEffect(() => {
    setRoundInProgress(started && (phase.name === 'play' || phase.name === 'error'));
  }, [started, phase.name, setRoundInProgress]);

  async function send(puzzles: RobotPuzzleResult[]) {
    setPhase({ name: 'saving' });
    try {
      const body: RobotResult = { level: round.level, puzzles };
      const res = await submitResult(body);
      setPhase({
        name: 'done',
        solved: puzzles.filter((p) => isSolved(round.level, p)).length,
        xpAwarded: res.xpAwarded,
        progress: res.progress,
      });
      setCurrent(res.progress);
    } catch {
      setPhase({ name: 'error' });
    }
  }

  function next(result: RobotPuzzleResult) {
    const all = [...results, result];
    setResults(all);
    if (all.length === ROUND_LENGTH) void send(all);
  }

  function playAgain() {
    setRound(newRound(current));
    setResults([]);
    setStarted(false);
    setPhase({ name: 'play' });
  }

  if (phase.name === 'saving') {
    return (
      <section className="rr" data-testid="robot-route" data-locale={locale}>
        <p aria-busy="true">{t('result.saving')}</p>
      </section>
    );
  }

  if (phase.name === 'error') {
    return (
      <section className="rr" data-testid="robot-route" data-locale={locale}>
        <p className="error-message" role="alert">
          {t('result.error')}
        </p>
        <div className="rr-actions">
          <TryAgainButton className="rr-button" onClick={() => void send(results)}>
            {t('result.retry')}
          </TryAgainButton>
          {/* ENH-0054: the host's "Back to menu" is the only leave button here. */}
        </div>
      </section>
    );
  }

  if (phase.name === 'done') {
    const data: Partial<RobotData> = phase.progress.data ?? {};
    const after = clampRobotLevel(phase.progress.level);
    const points = data.last ?? 0;
    const stars = data.lastStars ?? 0;
    const bonus = data.lastBonus ?? 0;
    const line = levelLine(t, data.lastNote, after);
    const sameAsLevelLine = data.lastNote === 'oneMore' || data.lastNote === 'top';
    const mood: MascotMood = points >= ROUND_CHEER_FROM && stars !== 0 ? 'cheer' : 'help';
    const ottoLine =
      stars === 0
        ? t('result.tryAgain')
        : tm(mood === 'cheer' ? 'game.roundCheer' : 'game.roundHelp');
    return (
      <section className="rr rr-result" data-testid="robot-route" data-locale={locale}>
        <div className="rr-result__head">
          <div className="rr-result__mascot">
            <Mascot mood={mood} size="m" />
          </div>
          <div className="rr-result__intro">
            <h2 className="rr-result__title" ref={resultRef} tabIndex={-1}>
              {t('result.title', { solved: phase.solved, total: ROUND_LENGTH })}
            </h2>
            <p className="rr-result__otto" data-testid="rr-otto-line" data-mood={mood}>
              {ottoLine}
            </p>
          </div>
        </div>
        <p className="rr-result__points" data-testid="rr-result-points">
          {t('result.points', { points, max: MAX_POINTS })}
        </p>
        <TooFastNote correct={points} counted={data.lastCounted ?? points} />
        <StarRating
          stars={stars}
          max={MAX_STARS}
          label={t('result.stars', { n: stars, max: MAX_STARS })}
        />
        <p className="rr-result__xp" data-testid="rr-xp">
          {bonus > 0
            ? t('result.xpBonus', { xp: phase.xpAwarded, bonus })
            : t('result.xp', { xp: phase.xpAwarded })}
        </p>
        <LevelBadge
          level={t('level', { level: after })}
          xp={t('result.totalXp', { xp: phase.progress.xp })}
          animate={data.lastNote === 'up'}
        />
        {line ? (
          <p className="rr-result__level" data-testid="rr-level-line">
            {line}
          </p>
        ) : null}
        {sameAsLevelLine ? null : (
          <p className="rr-result__goal" data-testid="rr-goal">
            {goalLine(t, nextGoal(after, data.goodRounds ?? 0, MAX_LEVEL))}
          </p>
        )}
        <div className="rr-actions">
          <button type="button" className="rr-button" onClick={exit}>
            {t('result.home')}
          </button>
          <button type="button" className="rr-button rr-button--secondary" onClick={playAgain}>
            {t('result.again')}
          </button>
        </div>
      </section>
    );
  }

  const index = results.length;
  // Every puzzle solved in one or two tries adds two points to the run; anything else ends it.
  const streak = currentRun(results.flatMap((r) => pointsOf(round.level, r))) / 2;

  return (
    <section className="rr" data-testid="robot-route" data-locale={locale}>
      <div className="rr-meta">
        <span className="rr-badge">{t('level', { level: round.level })}</span>
        <span data-testid="rr-progress">
          {t('progress', { n: index + 1, total: ROUND_LENGTH })}
        </span>
      </div>
      <PuzzleView
        key={`${round.seed}:${index}`}
        puzzle={round.puzzles[index]!}
        index={index}
        isLast={index === ROUND_LENGTH - 1}
        streak={streak}
        t={t}
        locale={locale}
        onFirstTry={() => setStarted(true)}
        onNext={next}
      />
    </section>
  );
}

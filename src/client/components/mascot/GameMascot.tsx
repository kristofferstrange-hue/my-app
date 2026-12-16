import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { playSound } from '../../audio';
import { Mascot, type MascotMood, type MascotSize } from './Mascot';

/** How many lines Otto has for each kind of answer (`mascot:game.right.1` ... `.3`). */
export const REACTION_LINES = 3;

type LineNo = 1 | 2 | 3;

/** Otto's mood for an answer: cheer when right, help (kind, never "wrong") when not. */
export function reactionMood(right: boolean): MascotMood {
  return right ? 'cheer' : 'help';
}

/** Which of the lines to use for `turn` (e.g. the question number): varies, but predictable. */
export function reactionLineNo(turn: number): LineNo {
  const safe = Number.isFinite(turn) ? Math.abs(Math.trunc(turn)) : 0;
  return ((safe % REACTION_LINES) + 1) as LineNo;
}

/**
 * Otto's reaction to one answer (ENH-0027): his mood and a short line from the `mascot`
 * namespace, "Great job!" when right or a gentle "Almost! Let's look together." when not.
 * `turn` picks one of the lines, so they vary from question to question.
 */
export function useMascotReaction(
  right: boolean,
  turn: number,
): { mood: MascotMood; line: string } {
  const { t } = useTranslation('mascot');
  const no = reactionLineNo(turn);
  return {
    mood: reactionMood(right),
    line: right ? t(`game.right.${no}`) : t(`game.wrong.${no}`),
  };
}

export interface GameMascotProps {
  mood: MascotMood;
  /** What Otto says, already translated. Normal text: put it inside the game's live region. */
  children: ReactNode;
  /** Default `s` (48 px), so the answer buttons and Next stay on screen on a phone. */
  size?: MascotSize;
  className?: string;
}

/**
 * Otto with a short speech line, for game screens (ENH-0027). The picture is decorative
 * (`aria-hidden`); the line is plain text, so a screen reader reads it once as part of the
 * feedback around it. One row (the line wraps beside Otto) when there is room; when the row is
 * too narrow for Otto and a readable line, e.g. 200% text on a phone, the line moves under Otto
 * (BUG-0017, see `mascot.css`).
 * A mood change plays Otto's short animation (none with reduced motion).
 *
 * Sound (ENH-0030): showing Otto cheering plays the cheer, showing him helping plays the
 * gentle "next time" sound, when the kid has Sounds on. Every game that uses GameMascot gets
 * this without code of its own; the text and Otto stay the real signal.
 *
 * ```tsx
 * const otto = useMascotReaction(right, questionIndex);
 * <div role="status" aria-live="polite">
 *   <p>Right!</p>
 *   <GameMascot mood={otto.mood}>{otto.line}</GameMascot>
 * </div>
 * ```
 */
export function GameMascot({ mood, children, size = 's', className }: GameMascotProps) {
  useEffect(() => {
    if (mood === 'cheer') playSound('right');
    else if (mood === 'help') playSound('wrong');
  }, [mood]);
  return (
    <div
      className={['game-mascot', className].filter(Boolean).join(' ')}
      data-testid="game-mascot"
      data-mood={mood}
    >
      {/* BUG-0017: the outer box is the size container, this row is what stacks when narrow. */}
      <div className="game-mascot__row">
        <Mascot mood={mood} size={size} />
        <p className="game-mascot__line">{children}</p>
      </div>
    </div>
  );
}

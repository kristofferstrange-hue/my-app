import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '../../i18n';
import en from '../../i18n/en/mascot.json';
import nb from '../../i18n/nb/mascot.json';
import { GameMascot, REACTION_LINES, reactionLineNo, reactionMood, useMascotReaction } from '.';

describe('GameMascot (ENH-0027)', () => {
  it('cheer when right, help when not', () => {
    expect(reactionMood(true)).toBe('cheer');
    expect(reactionMood(false)).toBe('help');
  });

  it('cycles through the lines by turn, and copes with odd turns', () => {
    expect([0, 1, 2, 3, 4, 5].map(reactionLineNo)).toEqual([1, 2, 3, 1, 2, 3]);
    expect(reactionLineNo(-1)).toBe(2);
    expect(reactionLineNo(Number.NaN)).toBe(1);
    expect(reactionLineNo(2.7)).toBe(3);
  });

  it('has every line in en and nb, and the wrong-answer lines never say "wrong" or "bad"', () => {
    for (const lines of [en.game, nb.game]) {
      expect(Object.keys(lines.right)).toHaveLength(REACTION_LINES);
      expect(Object.keys(lines.wrong)).toHaveLength(REACTION_LINES);
      for (const line of [...Object.values(lines.wrong), lines.roundHelp]) {
        expect(line).not.toMatch(/\b(wrong|bad|incorrect|feil|dårlig|galt)\b/i);
      }
    }
  });

  it('renders a decorative Otto and the line as plain text', () => {
    const html = renderToStaticMarkup(
      <I18nextProvider i18n={createI18n({ lng: 'en' })}>
        <GameMascot mood="cheer">Great job!</GameMascot>
      </I18nextProvider>,
    );
    expect(html).toContain('data-testid="game-mascot"');
    expect(html).toContain('data-mood="cheer"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('role="img"');
    expect(html).not.toContain('aria-live');
    // Small by default (48 px), so it stays out of the way on a phone.
    expect(html).toContain('width="48"');
    expect(html).toContain('<p class="game-mascot__line">Great job!</p>');
  });

  it('BUG-0017: Otto and his line share one row inside the size container', () => {
    const html = renderToStaticMarkup(
      <I18nextProvider i18n={createI18n({ lng: 'en' })}>
        <GameMascot mood="help" className="extra">
          Almost!
        </GameMascot>
      </I18nextProvider>,
    );
    // The outer box is the container mascot.css queries; the row is what stacks when narrow.
    expect(html).toMatch(
      /^<div class="game-mascot extra"[^>]*><div class="game-mascot__row"><svg [^]*<\/svg><p class="game-mascot__line">Almost!<\/p><\/div><\/div>$/,
    );
  });

  it('useMascotReaction gives the mood and the translated line (en and nb)', () => {
    function Probe({ right, turn }: { right: boolean; turn: number }) {
      const { mood, line } = useMascotReaction(right, turn);
      return (
        <span>
          {mood}|{line}
        </span>
      );
    }
    const render = (lng: 'en' | 'nb', right: boolean, turn: number) =>
      renderToStaticMarkup(
        <I18nextProvider i18n={createI18n({ lng })}>
          <Probe right={right} turn={turn} />
        </I18nextProvider>,
      );
    expect(render('en', true, 0)).toBe('<span>cheer|Great job!</span>');
    expect(render('nb', true, 0)).toBe('<span>cheer|Kjempebra!</span>');
    expect(render('en', false, 0)).toBe('<span>help|Almost! Let&#x27;s look together.</span>');
    expect(render('nb', false, 0)).toBe('<span>help|Nesten! Vi ser på det sammen.</span>');
  });
});

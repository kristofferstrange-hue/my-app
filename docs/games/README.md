# New learning games: ideas and design

For kids 10-14 in en/nb/fr. Every game uses the same plug-in contract as Math
(`src/apps/<id>/`, see `docs/architecture.md` section 4) and the shared pieces: scoring and
levels (`src/shared/game/`), Otto reactions, reward XP, sounds, result screen. All content is
our own inline SVG and text: no external assets, CSP unchanged. The server checks every answer
from compact question parameters; a claimed score is never read.

## Common shape
- One round = 10 different questions, 4 answer buttons, exactly one right.
- Levels go up after 2 good rounds (9+), down after 2 hard rounds (5 or fewer); XP is kept.
- A wrong answer always teaches: it shows the right answer, WHY (a drawing or the rule), and,
  when the kid's pick follows a common mistake, names that mistake.
- Later slices only add levels and question kinds, never change the stored data shape, so a
  rollback just clamps the level (as Math did for ENH-0038). No migrations.

## The three games
| Game | What kids learn | Wrong answer explains | Slices (effort) |
|---|---|---|---|
| **Pattern hunt** `pattern-hunt` | Spot the rule in number sequences (+d, −d, ×2, halves, squares, alternating, growing jumps, "add the two before") and repeating shape patterns | The jump under each gap (`+3 +3 +3`), the rule in one sentence, an equation line; shapes: the repeating block boxed | ENH-0046 levels 1-5 (M) · ENH-0047 detective level: shape+colour, missing middle (S) |
| **Fraction bakery** `fraction-bakery` | What a fraction means, comparing, equal fractions, simplest form, percent and decimals | Draws it: numbered pizza slices; two equal-length bars to compare; slices cut finer to show 2/4 = 4/8; a 100-square bar for percent | ENH-0044 name and compare, levels 1-3 (L) · ENH-0048 equal and simplest, 4-5 (M) · ENH-0049 percent and decimals, 6-7 (M) |
| **World trip** `world-trip` | Countries and capitals of Europe, then flags, then the world | The right fact with its region, what the kid's pick really is ("Bratislava is the capital of Slovakia"), and look-alike pairs side by side | ENH-0045 Europe capitals (M) · ENH-0050 Europe flags (L) · ENH-0051 world (not refined) · ENH-0052 map (idea) |

## Key decisions
- World trip names, capitals and flags are our own (ADR-0006). `Intl.DisplayNames` only
  serves as a check in a unit test. Flags are drawn from a data table, not emoji or image
  files. French questions avoid "de la / du / des" before country names.
- Fraction maths on the server uses whole numbers only (cross-multiplication, hundredths), never
  floats. Decimals and percent are formatted per locale (0,75 and "75 %" in fr).
- Colour is never the only clue (patterns and pizza slices also differ in shape or fill).

## Order
1. Pattern hunt (ENH-0046, M): no new art beyond 4 shapes, no migration, touches only its own
   folder and one registry line.
2. World trip capitals (ENH-0045, M) and Fraction bakery slice 1 (ENH-0044, L).
3. Then ENH-0047, ENH-0048, ENH-0049, ENH-0050.

French strings for the native-speaker check (TASK-0046) are listed in each item.

# Release notes — Sprint 02

Releases on production: v0.6.0 (2026-12-02) and v0.7.0 (2026-12-04).

Live app: <https://skillquest.eikeli.workers.dev>

## What's new for you and the kids

"Tell the time" (in Norwegian: "Lær klokka") is now a full game. It has five levels, it finds the
right level for each kid, it explains mistakes, and Otto the otter plays along.

**For the kids**

- **Two new clock levels.** Level 4 practises every five minutes ("twenty-five past three", nb
  "fem på halv fire"). Level 5 practises any minute ("seven minutes past three", nb "sju minutter
  over tre"). Level 5 is the top level.
- **The game finds the right level.** 9 or 10 right in two rounds in a row: up one level. 5 or
  fewer right in two rounds in a row: back one level, so it gets a bit easier. Kids never lose
  points (XP) when they go back.
- **Tricky times.** A time a kid gets wrong comes back in later rounds ("Let's try this one
  again"), at most 3 per round. After 2 right answers in different rounds it is learned, and the
  result says "You learned 1 tricky time!".
- **Help after a wrong answer.** The clock labels its hands, and "How to read it" (nb "Slik
  leser du klokka") explains the time in simple words. The kid taps **Got it** (nb
  **Skjønner!**) to go on.
- **Points, streaks and stars.** Each right answer gives 10 XP. From the 3rd right answer in a
  row, each one gives 2 extra XP, and the game says "3 in a row!". A perfect round gives 116 XP.
  Each round gets 0 to 3 stars.
- **A result screen.** After a round the kid sees the stars, the points, their level and what
  they need for the next level. It also lists the times to practise again.
- **Otto the otter.** Otto says hello on the sign-in and home pages ("Ahoy, ola_99!", nb "Ohoi,
  ola_99!"). In the game he cheers on a right answer ("Great job!", nb "Kjempebra!") and says
  something kind on a wrong one ("Almost! Let's look together.", nb "Nesten! Vi ser på det
  sammen."). He also reacts to the round on the result screen.
- **Correct Norwegian clock times.** You chose how the game says times that are not on a
  five-minute mark. It counts from the nearest whole or half hour and uses "minutter", for
  example 3:16 is "fjorten minutter på halv fire" and 3:01 is "ett minutt over tre".

**Fixes you may notice**

- On a phone, the language buttons no longer cover the game title or the page heading, also with
  large text. The admin page and the **Sign in** button fit the screen.
- After a wrong answer on a phone, the clock and the explanation stay in view together.
- If a sign-in ends while the app is open, the app now goes back to the sign-in page with
  "Please sign in first." (nb "Du må logge inn først."). Before, kids could get stuck.
- "New!" stays on a game card until the kid has finished a whole round of that game.

**For you, the parent: progress is safe**

- Every kid's level, points and tricky times are stored on the server and carried over to the
  new version.
- If a release ever has a problem, the team fixes it with a new release instead of going back to
  an old version. Old versions can't read the new progress, so the team doesn't use them. No
  progress is deleted.

**Small known issues**

- On a very small phone (320 px wide) with text at 200%, the Norwegian "Slik leser du klokka"
  text sticks out a little and the page scrolls sideways. (BUG-0013)
- On the same small phone with text at 200%, Otto's line wraps after a few letters and is hard to
  read. Nothing is lost. (BUG-0017)
- A right answer tapped very fast (under 0.3 seconds) gives no points, no stars and doesn't count
  for the level. The result doesn't say why yet, so a round can show "You got 10 of 10" with 0
  stars. Tell the kids to look at the clock before they tap. (ENH-0037)

**Not there yet**

- A second game mode (match a digital time to a clock) and sounds come in a later sprint.
- You still can't change a kid's PIN or nickname, or delete an account (ENH-0008).
- A round still has no "stop" button. Use the browser's back button. A round that isn't finished
  isn't saved.

Step-by-step help: the [user guide](../user-guide.md), especially
[Play "Tell the time"](../user-guide.md#play-tell-the-time).

## Technical summary

| Version | Date | Commit | Highlights |
|---|---|---|---|
| v0.6.0 | 2026-12-02 | `9c3141b` | Levels 4-5, adaptive levels and tricky times, wrong-answer explanation, Otto, layout and session fixes |
| v0.7.0 | 2026-12-04 | `1e2a391` | Points with streak bonus and stars, result summary, Otto in the game, final nb clock wording |

Both releases had a QA GO with no open S1/S2 bugs (release policy B). Staging smoke passed 11/11
for each release candidate. Run links are in the [runbook release history](../runbook.md#release-history).

**Tell the time**

- Levels 4 (five minutes) and 5 (any minute); level-5 distractors are typical mistakes.
  (ENH-0031)
- Adaptive levels: up after 9+ in two rounds in a row, back one after 5 or fewer in two rounds in
  a row, no XP lost; tricky times, max 3 per round; taps under 0.3 s don't count. Progress data
  v2. (ENH-0032)
- "How to read it" explanation with labelled hands after a wrong answer. (ENH-0013)
- Streak bonus, 0-3 stars, result summary with level badge and what's next; server-side recount,
  max 116 XP per round; a time asked twice is rejected. Progress data v3. (ENH-0012)
- Otto reacts to right and wrong answers and to the round. (ENH-0027)
- nb wording for non-five minutes, decided by the stakeholder. (TASK-0038)

**Otto, layout and session**

- Otto as a reusable mascot with four moods and reduced-motion support (ENH-0022); greeting on
  the sign-in and home pages (ENH-0028).
- Phone and large-text layout fixes. (BUG-0006, BUG-0007, BUG-0010, BUG-0012)
- An ended session sends the kid back to sign in. (BUG-0009)
- "New!" stays until a round is finished. (ENH-0026)

**Rollback**

- Do not roll back below v0.7.0: older builds can't read progress data v3, and the game and home
  game list fail for kids who played since. Roll forward instead. See the
  [runbook](../runbook.md#roll-back). (TASK-0043)

**Behind the scenes**

- Security updates of build tools (BUG-0015, BUG-0016) and more stable e2e tests (BUG-0004,
  BUG-0011, TASK-0019, TASK-0040). None of this changes the app.

**Status and known issues**

- Sprint 02 regression (QA, 2026-12-03): GO for v0.7.0, no open S1/S2.
- Open: BUG-0013 (S3), BUG-0017 (S4), ENH-0037, and BUG-0014 (flaky tell-time e2e tests).
- Stretch items not started: ENH-0011 (second mode), ENH-0030 (sounds), ENH-0008 (edit or delete
  a user).

Full list of changes: [CHANGELOG.md](../../CHANGELOG.md).

# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

One line per done backlog item, ending with its ID.

## [Unreleased]

### Added

- After you create a user or approve a kid's request, the admin page shows a card with the nickname, "Kid" or "Grown-up", and a reminder to pass on the PIN (the PIN itself is never shown). It replaces the "User ... created" and "can now sign in" lines. ENH-0023

### Changed

- Match the clock: the digital time you have to find is now big (56 px, it was as small as normal text) and still fits on one line on a small phone with large text. ENH-0059
- Measuring lab: the sum ("11 cm = ? mm") is now shown big, up to twice the size, and still fits a small phone with large text. ENH-0060
- Updated hono (4.13.26, fixes a low-severity advisory in a part we do not use), wrangler and the other Cloudflare tools, the React types and the Node setup step in CI. Dependabot no longer offers four majors we have postponed; security updates still come. Developers only. TASK-0065
- The first page loads faster: each game's texts now load when the game is opened, not on every page (main bundle 144.03 -> 127.95 KB gzip). All languages come together, so switching language in a round still works at once, also offline. ENH-0061

### Fixed

- The admin page's "Reports" and "Requests" headings show a number only once the list has loaded, instead of "(0)" while loading or next to an error. BUG-0048
- Deploy and smoke logs, step names, summaries and artifacts on GitHub no longer show the app's web address: each job finds it itself and masks it first, and the smoke test fails if it has no address to test. Developers only. BUG-0045
- Fraction bakery with large text on a small phone: "hundredths:" and "hundredeler:" in the line about a tenths/hundredths mix-up no longer split mid-word. BUG-0047

## [0.14.0] - 2026-12-26

Released from `231cf7a` (Deploy production run 51945045403). Migrations 0008 and 0009 (additive);
rolling back to v0.13.0 is safe (see the runbook).

### Added

- An hourly uptime check of production `/api/health` (GitHub Actions). If the site is down, the repo owner gets GitHub's "Run failed" e-mail; nothing to set up. Developers only. TASK-0012
- "Tell us": a small button at the bottom of every signed-in page (home, every game, My rewards, settings, admin) opens a dialog where a kid (or a grown-up) picks "Something is wrong" or "I have an idea" and writes up to 500 characters; a round in progress is kept. The page, language, version, screen size and text size are attached and shown before sending. The admin page lists them first under "Reports (n)" with "Done" (deletes the report) and "Copy all". Limits: 5 per user per hour, 200 open reports. Migration 0009 (additive; rolling back to v0.13.x is safe). ENH-0057
- Fraction bakery levels 6-7: percent ("3/4 = ? %", "75 % = ?") and decimals with hundredths ("0,07"), written the local way (0.75 / 0,75, 75% / 75 %). A wrong answer colours a 100-square chocolate bar and shows 3/4 = 75/100 = 75 % = 0,75, and calls out the "0,4 is not 4 hundredths" slip. Rolling back lowers a stored level 6-7 to 5. ENH-0049
- New game "Measuring lab": convert and compare metres, grams, litres and minutes over 5 levels (length; mass and volume; decimals; compare; time). A wrong answer shows the unit staircase or time ladder with a worked line and names the typical slip; numbers use a decimal comma in nb and fr. The server checks every answer in whole base units. No migration: older builds just ignore the game. ENH-0058

### Changed

- `package.json` now requires Node 22.22.0 or newer (react-router needs it), so npm warns on an older Node 22 instead of failing in a confusing way. Developers only. TASK-0026
- README, user guide and admin guide match the live app: production is live in English, Norwegian and French; the user guide covers Math and Music and sounds; the admin guide gives the click paths for Edit (incl. a kid's new PIN), Unlock and Delete. TASK-0054
- Every admin API route is checked automatically, from the app's own route list, to refuse signed-out users, kids and foreign origins without changing data; a new admin route is covered without extra tests. Developers only. TASK-0035
- One account can save at most 60 game rounds a minute (a real kid plays fewer than 20), so a looping or forged client cannot use up the free database budget; past it the game shows "could not save" with Try again, which works after a minute. ENH-0024
- When a game cannot save a round (offline or server error), keyboard focus now starts on "Try again" in every game, and again after each failed retry, instead of falling back to the top of the page. Mouse and touch users see no change. ENH-0056

### Fixed

- A round is saved once when the answer to "save" is lost and the kid presses "Try again" (no double XP or daily goal count): the game host sends an `Idempotency-Key` and the server answers a resend as a replay. Migration 0008 adds `app_results.round_key` and a partial unique index (additive; v0.13.0 ignores them). BUG-0044
- Match the clock with large text on a phone: "ettermiddagen" in the 24-hour line no longer splits mid-word, and the "Bonne réponse" tag and clock names stay inside their clock buttons. BUG-0043
- In every game Otto's speech bubble keeps its intended width (at most 18rem) on wide screens: the page-wide paragraph style no longer overrides game text styles. On a small phone with large text the 0-star line on the result screen of Math, Fraction bakery, Pattern hunt and World trip now stays inside the card, as in Tell the time. Everything else looks as before. ENH-0055

## [0.13.0] - 2026-12-17

Released from `42c27d7` (Deploy production run 50071293632). Migration 0007 (additive); rolling back to
v0.12.0 is safe (see the runbook).

### Added

- Tell the time has a second way to play, "Match the clock": the kid sees a digital time (from level 4 also 24-hour times like 15:45) and picks the matching clock out of 4. A mode picker comes first. Both modes share one level and one XP total; stored progress keeps clock-face times, so rolling back to v0.12.x is safe. ENH-0011
- Fraction bakery levels 4-5: equal fractions ("2/4 = ?/8", "3/? = 9/12", "Which picture shows the same amount?") and simplest form. A wrong answer shows both pictures with the same coloured area, the thin cut lines and the equation. Rolling back lowers a stored level 4-5 to 3. ENH-0048
- A daily goal across all games on the home page: 3 rounds with XP per Oslo day, a gentle "days in a row" count and a one-time "Today's goal reached!" notice in the game. Migration 0007 adds the table `user_daily_goal` (additive; v0.12.x ignores it). ENH-0020

### Changed

- On the "could not save" screen every game shows two buttons: "Try again" and the shared "Back to menu", which asks "Leave this round?" first. The game's own "Back to the start page" stays only on the result screen. ENH-0054
- CI runs the e2e tests in 3 parallel shards, with one `E2E` job that is green only when all 3 are (about 8 minutes instead of 18-20). Developers only. TASK-0061

### Fixed

- After a wrong answer, "Got it" no longer floats over the feedback, Otto and the explanation in any game. It sits right after the explanation, keeps whole words at 320 px with 200% text ("Skjønner!"), and keyboard focus goes to the explanation, with "Got it" as the next Tab stop. BUG-0022, BUG-0030
- With large text on a phone, Otto's line in every game moves under him instead of breaking words every few letters, and Tell the time's 0-star line ("Bel entraînement ! On recommence ?") stays inside the result card. BUG-0017, BUG-0042
- The "New reward" notice on a game's result screen fits a small phone with large text: the picture goes above the title and the words stay inside the card (no sideways scroll). BUG-0041
- World trip flags: Slovenia's three stars have 6 points, Croatia's chequer stays inside its shield, and Moldova's eagle has spread wings, a beak holding a cross and the shield on its chest. BUG-0040
- Fraction bakery: the server refuses a round that asks the same compare question twice in reverse order (3/8 vs 5/8 and 5/8 vs 3/8). BUG-0039

## [0.12.0] - 2026-12-15

Released from `6f29b22` (Deploy production run 49567946607). No database migrations; rolling back to
v0.11.1 is safe (see the runbook).

### Added

- Every game has a "Back to menu" button above its title; in the middle of a round it first asks "Leave this round?" (an unfinished round saves nothing, XP and level stay as they were). ENH-0053
- Pattern hunt level 6 "detective": patterns where shape and colour each repeat on their own rhythm (every colour also has its own fill style, so colour is never the only clue), and number patterns with a missing term in the middle ("What is missing?"). Rolling back clamps a stored level 6 to 5. ENH-0047
- World trip asks about the flags of Europe: half of every round is "Which country has this flag?" or "Which is the flag of Norway?" (all 45 flags drawn by the game itself, look-alikes as wrong options), and a wrong pick shows both flags side by side with the difference ("Look at the order of the stripes.") and their colours. ENH-0050
- New game "Fraction bakery": name the fraction of a pizza or bar, pick the picture for a fraction, more or less than half, and compare fractions (levels 1-3); a wrong answer draws and numbers the slices. ENH-0044

### Changed

- CI skips the full run for pushes that change only prose (`team/**`, `docs/**`, `.claude/**`, `**/*.md`); the release guard then checks the nearest ancestor with green CI and staging. Developers only. TASK-0053

### Fixed

- World trip on a tablet or desktop shows the four answers 2 x 2, and country and capital names wrap only between words, also in the explanation card at 320 px with 200% text. BUG-0037, BUG-0029

### Security

- Slow PIN guessing is stopped: after 10 wrong PINs in 24 hours a nickname pauses for a day ("Too many tries today", in English, Norwegian and French); the parent's Unlock ends both pauses. The "ask for an account" form now limits how many taken nicknames one device can try (10 per hour), so nobody can quickly list who has an account. The admin list shows a daily pause in hours ("Locked (24 h)"). No migration. BUG-0038
- Audit before making the repo public: no secrets found in the history, `SECURITY.md` added, and the deploy and `admin-access.yml` workflows no longer put an admin setup or recovery code in job summaries or artifacts when the repo is public. TASK-0058
- The admin-code guard reads the repo's live visibility instead of the run's stored event, so re-running an old run from before the repo went public cannot publish a code. TASK-0060

## [0.11.1] - 2026-12-09

Released from `29fa306` (Deploy production run 48237927408). No database migrations; rolling back to
v0.11.0 is safe (see the runbook).

### Fixed

- Games on phones with large text: Pattern hunt answers (also 1 and 2 digits) get one button per row so the check or cross never covers the number; Math's "How to think" and Tell the time's marked answers, "How to read it" and "Let's practise these again" wrap only between words instead of every 1-2 letters; Tell the time's "How to read it" hand lines no longer make the page scroll sideways. BUG-0013, BUG-0028, BUG-0031, BUG-0032
- Math on phones with large text: answers with 1 or 2 digits on levels 9-11 now also get one button per row, so the number and its check or cross stay inside the button. BUG-0036
- Tests: the admin "Progress" browser test no longer times out at random on desktop in CI. TASK-0055

## [0.11.0] - 2026-12-08

Released from `d74773d` (Deploy production run 48169945300). Database migration 0006 added one empty
column for Otto's outfit (`user_rewards.equipped`); nothing else in the database changed. Rolling
back below this release is safe (see the runbook).

### Added

- Sign-in page: "No account? Ask for one" lets a kid pick a nickname, PIN and language; the request waits for a grown-up (at most 3 per hour from one device, 20 waiting, gone after 30 days) and cannot sign in before it is approved. ENH-0006
- Admin console: "Requests (N)" lists kids who asked for an account; Approve creates the kid with the PIN they chose, Reject removes the request after a confirmation. ENH-0009
- New game "World trip": the countries and capitals of Europe on 4 levels in en/nb/fr; a wrong answer shows the right capital with its region, what the kid's pick really is, and look-alikes such as Slovakia/Slovenia side by side. Fits a 320 px phone with 200% text. ENH-0045, BUG-0023
- New game "Pattern hunt": find what comes next in number sequences (+3, −5, ×2, halves, squares, changing jumps, "add the two before") and repeating shapes on 5 levels; a wrong answer shows the jumps between the numbers, the rule and one sum (or the repeating block boxed). Big answers and shape blocks fit a small phone with 200% text. ENH-0046, BUG-0027
- Rewards: five outfits for Otto (striped scarf, life ring, telescope, captain's hat, pirate hat) unlock on the reward track; on My rewards a kid picks one (or "No outfit") and Otto wears it on the home page and in every game, on every device. Locked outfits cannot be put on, and nothing can be bought or traded. ENH-0040
- Math: after division come three new levels: adding and taking away within 100, then with carrying and borrowing, then within 1000, with a "split into hundreds, tens and ones" explanation and near-miss answer choices. ENH-0039
- Results: the games say how many right answers were too fast to count ("3 answers were too fast to count. Look carefully before you tap!"), so 10 of 10 with 0 stars makes sense. ENH-0037

### Changed

- Rewards: when today's reward XP is full, the round that fills it says kindly that the kid can keep playing and levelling up; later rounds get one short line, and a 0 XP round says nothing. ENH-0043

### Fixed

- Phones with large text: My rewards, the home page, Settings and the Music/Sounds switches wrap only between words (no more "Premien/e" or "Musi/kk"); the layout test checks this and no longer flakes on Settings. BUG-0019, BUG-0021, TASK-0050
- Phones with large text: "Ask for an account", the sign-in link, buttons, language choices, the admin console and Otto's speech bubble no longer break short words in the middle ("Engl/ish", "Sen/d"). BUG-0025, TASK-0051
- Tests: the "signed out while you play" browser test no longer times out on desktop in CI. BUG-0026

## [0.10.1] - 2026-12-08

Released from `234e284`. Database migrations 0004 (rewards) and 0005 (rebuilds `users` to allow `fr`) were applied to production. v0.8.0 and v0.10.0 were never deployed (red CI; the release guard stopped them).

- Sounds: a Music switch (calm background music, off at first) and a Sounds switch (clicks, a cheer for right answers and level-ups, a gentle sound for wrong ones), remembered per kid on each device. ENH-0030
- Math: after "mixed problems" come the 2, 5 and 10 times tables, then all tables 1-10, then division (never by 0, always a whole answer), with a "times is adding again and again" explanation; Otto only says "Let's make ten" when the question makes ten. ENH-0038, BUG-0018
- French for the games: Tell the time says times the French way ("trois heures et quart", "quatre heures moins le quart") with French explanations, Math is in French too, and Français is in every language picker. ENH-0041
- New game "Math": add and take away within 20 on 5 levels that adapt, with the same XP, stars,
  streaks and Otto as Tell the time, and a short "make ten" explanation after a wrong answer. (ENH-0015)
- Admin console: edit a user (name, role, language), give them a new PIN (signs them out
  everywhere), unlock them after too many wrong PINs, or delete them after a confirmation. The
  last grown-up can never be deleted or made a kid. (ENH-0008)
- Reward track: XP from any game also unlocks 10 stickers and medals on a new "My rewards" page
  (up to 400 reward XP a day; kids who already played start with up to 1000). (ENH-0035)
- Tests: local e2e runs serialize their database seeding and retry a busy database, so the
  seeded game tests no longer time out or fail at random. (BUG-0014)
- Admin console: "Progress" on each user shows the games they have played, the level and XP
  reached, and when each was last played ("today", "3 days ago"). (ENH-0018)
- French (Français) as a third language for the whole app: sign-in, home, settings, admin, errors
  and Otto. It is not offered in the language buttons or the admin form yet, until the games
  speak French too and the wording is checked (ENH-0041, TASK-0046). The database now allows
  `fr` (migration 0005, no data changes). (ENH-0036)

## [0.7.0] - 2026-12-04

### Added

- Tell the time: a streak bonus (+2 XP for each right answer from the 3rd in a row, "3 in a row!"
  while you play; a perfect round gives 116 XP), 0 to 3 stars per round, and a result summary
  with a level badge and what's next. A result with the same time asked twice is rejected, and
  very fast taps (under 0.3 seconds) earn no XP. (ENH-0012)
- Otto cheers and helps in Tell the time: he cheers on a right answer, says something kind on a
  wrong one, and reacts to the round on the result screen. (ENH-0027)

### Changed

- Tell the time in Norwegian says "minutter" for every time that is not on a five-minute mark,
  counted from the nearest whole or half hour: 3:07 is "sju minutter over tre", 3:16 is "fjorten
  minutter på halv fire" (was "fjorten på halv fire"). Five-minute marks are unchanged. (TASK-0038)

### Fixed

- The dependency audit in CI passes again: the `ws` package used by the developer tooling is
  updated to 8.23.1 (high advisory GHSA-37g9-w4hg-h9qr). It is not part of the app. (BUG-0016)

## [0.6.0] - 2026-12-02

### Added

- Tell the time: levels 4 (every five minutes) and 5 (any minute). Level 5 is the highest.
  (ENH-0031)
- Tell the time: at level 5 the wrong answers are typical mistakes, such as reading the long hand
  to the nearest five (3:15 for 3:17) or one minute off (3:16). (ENH-0031)
- Tell the time adapts to you: 9 or 10 right in two rounds in a row moves you up a level, 5 or
  fewer in two rounds in a row moves you back one level (never below 1), and you keep all your
  XP. Times you get wrong come back as tricky times ("Let's try this one again", at most 3 per
  round) until you get them right in 2 different rounds (3 if you answered in a hurry). The
  result lists "Let's practise these again" and "You learned N tricky times!". Taps under 0.3 s
  do not count for levels. (ENH-0032)
- Tell the time: after a wrong answer the clock labels its hands and "How to read it" ("Slik
  leser du klokka") explains the time; tap Got it ("Skjønner!") to go on. (ENH-0013)
- Otto the otter, the SkillQuest mascot, for every page and game to use: four moods, three
  sizes, gentle motion that respects reduced motion. (ENH-0022)
- Otto greets kids on the sign-in and home pages (en/nb): "Ahoy, ola_99!" replaces "Hello,
  ola_99!". (ENH-0028)
- The runbook explains why a rollback below v0.6.0 breaks Tell the time and the home game list
  for kids who played since v0.6.0, and to roll forward instead. (TASK-0043)

### Changed

- "New!" stays on a game card until you have finished a round of it, even a round that scored
  0 points. (ENH-0026)

### Fixed

- Tell the time: after a wrong answer on a phone, the clock with the labelled hands stays in
  view next to the explanation. (BUG-0012)
- On a phone, the language buttons no longer cover the game title. (BUG-0010)
- With large text on a phone, the language buttons no longer cover the page heading. (BUG-0006)
- With large text on a phone, the admin page and the Sign in button fit the screen and do not
  scroll sideways. (BUG-0007)
- When your sign-in ends while the app is open, the next time the app talks to the server it
  takes you back to the sign-in page with "Please sign in first." ("Du må logge inn først.").
  (BUG-0009)
- The dependency audit in CI passes again: the `cross-spawn` package used by the developer
  tooling is updated to 7.1.2 (critical advisory GHSA-ghv9-86vm-4v8m). It is not part of the
  app. (BUG-0015)

## [0.5.0] - 2026-11-28

### Added

- New game "Tell the time" ("Lær klokka"): read a clock with hands and pick the right time out
  of 4, in rounds of 10, in English and Norwegian. Levels 1 to 3 (whole, half and quarter
  hours); 10 XP per right answer, and 8 or more right moves you up a level. (ENH-0010)

### Fixed

- Game cards on the home page now read their full text to screen readers: name, description,
  progress and "Play". (ENH-0010)

## [0.4.0] - 2026-11-27

### Added

- After signing in, kids see their games on the home page as cards with their level and XP, or
  "New!" for a game they haven't scored in yet. Until a game is installed it says "No games yet",
  and if the list can't load, "Try again" loads it again. Grown-ups also see an "Admin" button.
  (ENH-0004)
- A Settings page lets each kid choose English or Norsk (bokmål). The choice is saved on their
  account and used on every device they sign in on; the language buttons at the top save it too.
  (ENH-0005)
- A parent who forgot the admin PIN can choose a new one on /setup with a one-time recovery
  code. All their other sign-ins end. (TASK-0010)

## [0.3.0] - 2026-11-27

### Added

- Grown-ups have an admin page at /admin. It lists every user and has a form to create a new
  kid or grown-up with a nickname, PIN, role and language. Grown-ups see an "Admin" link on the
  home page; kids don't. (ENH-0007)
- The app can now host learning games as plug-ins: each game is one folder plus one line in the
  game list, with its own progress and results saved on the server. No games are installed yet;
  opening an unknown game shows "We couldn't find that game." with a link home. (TASK-0007)
- The admin guide explains what to do when a child is locked out after too many wrong PINs.
  (TASK-0020)

### Changed

- PIN hashing strength (PBKDF2 at 10000 rounds) was measured on staging and kept, so sign-in stays
  fast within the free plan (ADR-0001 Amendment 2). (TASK-0018)

## [0.2.0] - 2026-11-26

### Added

- Architecture overview and stack decision (ADR-0001). (tech-lead, Sprint 0)
- Documentation skeleton: docs index, user guide, admin guide, runbook, contributing guide and
  this changelog. (TASK-0004)
- Local dev environment (Node 22, Vite + Workers + local D1), CI, staging deploy on every merge to
  `main`, and a gated production deploy on Cloudflare (ADR-0002). (TASK-0001)
- Test strategy (`docs/testing.md`) and Playwright e2e, smoke and accessibility harness in `e2e/`.
  (TASK-0003)
- Walking skeleton: SkillQuest hello page, `GET /api/health` (D1 `SELECT 1`, build version,
  `503 degraded` when D1 fails) and the first D1 migration. (TASK-0002)
- Database schema for accounts, sessions, account requests, sign-in attempts, game progress and
  admin setup codes, plus `npm run db:seed:local` with two local test accounts (admin `admin` /
  PIN `123456`, learner `learner` / PIN `1234`). (TASK-0005)
- The app is now in English and Norwegian (bokmål). It picks the language of your browser and
  falls back to English. Switch language with the buttons at the top of the page; the app changes
  at once, without reloading, and remembers your choice on this device. (ENH-0001)
- Sign in with your nickname and PIN, and sign out again. The app remembers you on the device
  for 30 days after your last visit. The sign-in page is in English and Norwegian. (ENH-0002)
- A quick check after every deploy that the sign-in page shows up in English and Norwegian.
  (TASK-0016)
- Parents can create the grown-up account on /setup with a one-time code. (TASK-0013)

### Fixed

- The backlog tool (`scripts/backlog.py`) no longer crashes on the Windows console, and it writes
  item files as UTF-8 with Unix line endings. (BUG-0001)

### Security

- The site always uses a secure connection: `http://` addresses now redirect to `https://`.
  Forms sent over plain `http://` are refused instead of redirected. (BUG-0002)
- Every page and API response sends security headers, including a strict Content Security
  Policy and HSTS, so browsers block injected scripts and insecure connections. (TASK-0008)
- Guessing PINs is blocked: after 5 wrong PINs for a nickname, or 20 failed sign-ins from one
  device or connection, sign-in pauses for 15 minutes and says "Too many tries. Wait 15 minutes
  and try again." (ENH-0003)

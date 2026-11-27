# User guide

For learners aged 10–14 and the grown-up who helps them.

> **Status: draft.** In the app today: signing in and out, the "Too many tries" pause, and the
> language switcher. These sections match the app. The other sections describe the planned v1
> design in [architecture.md](architecture.md) and the backlog items, and their button names in
> **bold** may still change. Those sections keep a TODO marker until the tech-writer has checked
> them against the live app.

> **Translation.** This English file is the master copy. A Norwegian (bokmål) copy,
> `user-guide.nb.md`, will be added when the Norwegian UI text exists, so that button names match
> the screen. Keep both files in the same order with the same headings. See
> [CONTRIBUTING.md](../CONTRIBUTING.md#add-or-change-translations).

## What is this?

It is a place to practise skills with small games. Each game trains one thing. The first game
is **Tell the time**. You earn points, keep streaks and go up levels as you get better.

You need a username and a PIN to play. Your username is your nickname. Your PIN is your secret
code. A grown-up (the admin) makes your account or approves your request.

Are you the grown-up setting up the app for the first time? Start with
[For the grown-up: first sign-in](#for-the-grown-up-first-sign-in).

## Sign in

1. Open the app in your browser. You see the sign-in page with the title **SkillQuest**.
2. In **Username**, type your nickname, for example `ola_99`. Big or small letters both work.
3. In **PIN**, type your secret code. It is 4 to 8 numbers. On a tablet or phone you get a
   number keypad.
4. Tap **Sign in**.

You now see the welcome page. It says hello to you by name, for example "Hello, ola_99!".
Your games will show up here later.

You can also press **Enter** instead of tapping **Sign in**.

### If something is wrong

| You see | What to do |
|---|---|
| "Wrong username or PIN. Try again." | Check your nickname and your PIN, then try again. The PIN box is emptied for you. |
| "Your PIN is 4 to 8 numbers." | Your PIN is too short or has something that is not a number. Type it again. |
| "Use 3 to 20 letters (a-z), numbers, - or _." | Your nickname has a space or a letter like æ, ø or å. Check how it is spelled. |
| "Can't reach SkillQuest. Check your internet connection and try again." | Check that the tablet or computer is online, then try again. |

Keep your PIN secret. Do not tell it to friends.

### Too many tries

If you type a wrong PIN 5 times within 15 minutes, your nickname gets a pause. The next time you
tap **Sign in**, you see:

> Too many tries. Wait 15 minutes and try again.

What this means:

- Wait 15 minutes. Then sign in with the right PIN. It works again by itself.
- During the pause, even the right PIN does not work.
- Trying again during the pause does not make it longer. If you try later, the message tells you
  how many minutes are left.
- The pause keeps your account safe. Nobody can guess your PIN by trying lots of numbers.

Forgot your PIN? Ask your grown-up.

### Sign out

1. Go to the welcome page.
2. Tap **Sign out**.

You are back on the sign-in page.

Sign out when you are done, especially on a shared tablet or computer. If you do not sign out,
the app remembers you on this device and browser. It forgets you after 30 days without a visit.

### For the grown-up: about the pause

- The pause is per nickname. Anyone who types that nickname with wrong PINs can start it. It
  always ends by itself after 15 minutes.
- There is also a limit per device or internet connection: after 20 wrong sign-ins within
  15 minutes (any nicknames), sign-in from that connection pauses for 15 minutes. At home all
  devices often share one connection.
- You cannot end a pause early yet. An **Unlock** button in the admin pages is planned
  (ENH-0008), and so is setting a new PIN for a child who forgot theirs.

## Ask for an account

<!-- TODO(tech-writer): not in the app yet (ENH-0006). Check every step when it is built. -->

No account yet? Ask for one.

1. On the sign-in page, tap **Ask for an account**.
2. Pick a **username**: 3 to 20 characters, using letters, numbers, `-` or `_`.
   **Use a nickname, not your real name.**
3. Pick a **PIN** (4 to 8 numbers) and type it again in **Repeat PIN**.
4. Choose your **language**.
5. Tap **Send**. <!-- TODO(tech-writer): confirm button label (ENH-0006). -->

You see: "Your request was sent. A grown-up must approve it before you can sign in."
You cannot sign in until a grown-up approves it.

If you see "That username is taken", pick another one.

A request that nobody approves disappears after 30 days. Then you can ask again.

## Choose a game

<!-- TODO(tech-writer): not in the app yet (ENH-0004). Today the welcome page has no games. -->

After you sign in, you see all the games you can play, with your level and points for each.
Tap a game to start. To go back to the list, use the game's exit button.

<!-- TODO(tech-writer): add a screenshot of the landing page (ENH-0004). -->

## Change the language

The app speaks English and Norwegian (bokmål).

### The first time you open the app

The app uses the language of your browser. If your browser is set to Norwegian (bokmål, nynorsk
or just "Norwegian"), you see Norwegian. Any other language gives English.

### Switch the language

You can do this on the sign-in page and on the welcome page.

1. Look at the top right corner of the page.
2. Tap **English** or **Norsk (bokmål)**.

The text changes at once. You do not need to reload the page. The language you are using now is
the highlighted button.

The app remembers your choice on this device and browser for one year. Next time you open the
app, it starts in the language you chose, even if your browser uses another language.

### After you sign in

<!-- TODO(tech-writer): rewrite when ENH-0005 (settings) is built. Not in the app yet. -->

1. Open **Settings**.
2. Choose **English** or **Norsk (bokmål)**.

Your choice is saved to your account, so it stays the same on every device you use.

## Play "Tell the time"

<!-- TODO(tech-writer): rewrite with real screens when ENH-0010..ENH-0013 are done.
     Details of modes, points and levels may change during refinement. -->

You look at a clock and work out what time it shows.

### Ways to play

- **Read the clock:** you see a clock with hands. Choose the right time.
- **Match the clocks:** you see a digital time, like `3:30`. Choose the clock with hands that
  shows the same time.

### Points and levels

- You get points (XP) for every right answer.
- Get several right in a row for a streak bonus.
- At the end of a round you get stars.
- With enough points you reach the next level. Levels get harder step by step:
  whole hours → half hours → quarters → 5 minutes → any minute.

### When you get it wrong

That is how you learn. The app shows the right time and highlights the hour hand and the minute
hand. It also tells you the rule, for example: "the short hand shows the hour".

### Tip for Norwegian

In Norwegian, "halv fire" means 3:30, half an hour *before* four. "Fem på halv fire" is 3:25 and
"fem over halv fire" is 3:35. The game practises this.

## For the grown-up

- The app stores only a nickname, a hashed PIN, the chosen language and game progress. It does
  not store real names, emails, birth dates or trackers.
- To add a kid, and later to approve requests or reset a PIN, see the [admin guide](admin-guide.md).

### For the grown-up: first sign-in

The very first time, you make your own grown-up account. You get a link that ends in `/setup` and
a one-time code from the team. Follow the steps in
[runbook: create the grown-up account](runbook.md#parent-create-the-grown-up-account). After that,
sign in on the normal sign-in page and [add your kids](admin-guide.md#add-a-kid).

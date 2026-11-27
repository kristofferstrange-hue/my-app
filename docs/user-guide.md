# User guide

For learners aged 10–14 and the grown-up who helps them.

> **Status: draft.** In the app today: signing in and out, the "Too many tries" pause, the home
> page with your games, the language buttons and the **Settings** page. These sections match the
> app. No game is installed yet, so the home page says "No games yet". The other sections
> describe the planned v1 design in [architecture.md](architecture.md) and the backlog items,
> and their button names in **bold** may still change. Those sections keep a TODO marker until
> the tech-writer has checked them against the live app.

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

You now see your home page. It says hello to you by name, for example "Hello, ola_99!", and
shows your games. See [After you sign in](#after-you-sign-in).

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

1. Go to the home page.
2. Tap **Sign out** at the bottom of the page.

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
- Forgot your own grown-up PIN? See
  [admin guide: I forgot my PIN](admin-guide.md#i-forgot-my-pin).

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

## After you sign in

After you sign in, you see your home page. At the top it says hello to you by name. Below that,
under **Your games**, you see the games you can play.

### Your games

Each game is a big card. A card shows:

- the game's picture and name,
- one sentence about what the game trains,
- your progress: your **level** and your points, for example "Level 2" and "150 XP".

A game you have not got any points in yet shows **New!** instead of a level.

Tap a card to start the game. To go back to the home page, use the game's exit button.

What else you can see under **Your games**:

| You see | What it means |
|---|---|
| "No games yet" | No game is installed yet. The first game is on its way. |
| "Loading your games…" | Wait a moment. |
| "Oops! We couldn't load your games." | Something went wrong. Tap **Try again**. |
| "We can't reach SkillQuest. Check your internet connection." | Check that the tablet or computer is online, then tap **Try again**. |

### At the bottom of the page

- **Settings**: choose your language. See [Settings](#settings).
- **Admin**: only grown-ups see this button. It opens the admin page. See the
  [admin guide](admin-guide.md#open-the-admin-page).
- **Sign out**: see [Sign out](#sign-out).

<!-- TODO(tech-writer): add a screenshot of the home page once the first game is installed (ENH-0010). -->

## Change the language

The app speaks English and Norwegian (bokmål).

### The first time you open the app

The app uses the language of your browser. If your browser is set to Norwegian (bokmål, nynorsk
or just "Norwegian"), you see Norwegian. Any other language gives English.

### Switch the language

You can do this on every page except **Settings**: the sign-in page, your home page, a game,
and for grown-ups the setup and admin pages.

1. Look at the top right corner of the page.
2. Tap **English** or **Norsk (bokmål)**.

The text changes at once. You do not need to reload the page. The language you are using now is
the highlighted button.

The app remembers your choice on this device and browser for one year. Next time you open the
app, it starts in the language you chose, even if your browser uses another language.

When you are signed in, these buttons also save the language on your account, just like
[Settings](#settings).

### Settings

When you are signed in, you can choose your language in **Settings**.

1. On your home page, tap **Settings** at the bottom of the page.
2. Under **Language**, choose **English** or **Norsk (bokmål)**.

The whole app changes at once. The page says, for example, "Saved. SkillQuest is now in
English."

Your language is saved on your account. When you sign in on another tablet, phone or computer,
the app uses your language there too, even if that browser uses another language.

If the page says "We switched the language, but couldn't save it. Try again in a moment.", the
app is in the new language now, but your account still has the old one. Choose the language
again a little later.

To go back, tap **Back to the start page**.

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
- Forgot your own grown-up PIN? See [admin guide: I forgot my PIN](admin-guide.md#i-forgot-my-pin).

### For the grown-up: first sign-in

The very first time, you make your own grown-up account. You get a link that ends in `/setup` and
a one-time code from the team. Follow the steps in
[runbook: create the grown-up account](runbook.md#parent-create-the-grown-up-account). After that,
sign in on the normal sign-in page and [add your kids](admin-guide.md#add-a-kid).

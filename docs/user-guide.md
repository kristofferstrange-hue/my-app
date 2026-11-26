# User guide

For learners aged 10–14 and the grown-up who helps them.

> **Status: draft.** Only the language switcher is in the app so far. The rest of this guide
> describes the planned v1 design in [architecture.md](architecture.md) and the backlog items. Button names in **bold** are
> placeholders. The tech-writer checks every step against the live app before release and
> removes the TODO markers.

> **Translation.** This English file is the master copy. A Norwegian (bokmål) copy,
> `user-guide.nb.md`, will be added when the Norwegian UI text exists, so that button names match
> the screen. Keep both files in the same order with the same headings. See
> [CONTRIBUTING.md](../CONTRIBUTING.md#add-or-change-translations).

## What is this?

It is a place to practise skills with small games. Each game trains one thing. The first game
is **Tell the time**. You earn points, keep streaks and go up levels as you get better.

You need a username and a PIN to play. A grown-up (the admin) makes your account or approves
your request.

## Sign in

<!-- TODO(tech-writer): check every step against the live sign-in page when ENH-0002 is done
     (in progress). Button names and messages may change. -->

1. Open the app in your browser. You see the sign-in page.
2. Type your **username**. Big or small letters both work.
3. Type your **PIN**. A PIN is 4 to 8 numbers.
4. Tap **Sign in**.

You now see your games.

If you see "Wrong username or PIN", check both and try again.

### Too many tries

After 5 wrong tries in 15 minutes, the app stops you for 15 minutes. It shows how long to wait.
This keeps your account safe. Wait, then try again with the right PIN.

Forgot your PIN? Ask your grown-up. They can give you a new one.

### Sign out

Tap **Sign out** when you are done, especially on a shared tablet or computer. If you do not sign
out, the app remembers you on this device for up to 30 days.

<!-- TODO(tech-writer): confirm where the Sign out button is once ENH-0002/ENH-0004 are built. -->

## Ask for an account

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

After you sign in, you see all the games you can play, with your level and points for each.
Tap a game to start. To go back to the list, use the game's exit button.

<!-- TODO(tech-writer): add a screenshot of the landing page (ENH-0004). -->

## Change the language

The app speaks English and Norwegian (bokmål).

### The first time you open the app

The app uses the language of your browser. If your browser is set to Norwegian (bokmål, nynorsk
or just "Norwegian"), you see Norwegian. Any other language gives English.

### Switch the language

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
- To create accounts, approve requests or reset a PIN, see the [admin guide](admin-guide.md).

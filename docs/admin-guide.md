# Admin guide

For the parent who manages accounts.

> **Status.** In the app today: the admin page, the list of users and adding a kid or a grown-up
> (ENH-0007), a new PIN for a grown-up who forgot theirs (TASK-0010) and account requests
> (ENH-0009, v0.11.0). Sections that still say "planned" are being checked (TASK-0054).

## Before you start

- You need a **grown-up** account (the role is called `admin` inside the app).
- You make the first grown-up account yourself, on the `/setup` page, with a one-time code you
  get from the team. See [runbook: create the first admin](runbook.md#parent-create-the-grown-up-account).
- The admin page is only for grown-ups. The app checks this every time, not only on the screen.

## Rules for usernames and PINs

| Field | Rule |
|---|---|
| Username | 3 to 20 characters: `a-z`, `0-9`, `-`, `_`. Big or small letters both work; the app stores small letters. Must be unique. |
| PIN | A kid: 4 to 8 numbers. A grown-up: 6 to 8 numbers. |
| Role | **Kid** or **Grown-up** (`learner` or `admin` inside the app) |
| Language | English or Norsk (bokmål) |

Use nicknames, not real names. The app is designed to store no personal data.

## Open the admin page

1. Sign in with your grown-up account.
2. On the home page, tap **Admin**. Only grown-ups see this button.

The admin page has two parts: **New user** and **Users**. To leave it, tap
**Back to the home page**.

## Add a kid

1. On the home page, tap **Admin**.
2. Under **New user**, type a nickname in **Username**, for example `ola_99`.
3. Under **Who is it for?**, choose **Kid**.
4. In **PIN**, type a secret code of 4 to 8 numbers.
5. In **Type the PIN again**, type the same code again.
6. Under **Language**, choose **English** or **Norsk (bokmål)**. It starts on the language the
   page is in now.
7. Tap **Create**.

The page says **"User ola_99 created."** and the kid shows up in the list. The form is empty
again, ready for the next kid.

Give the kid their nickname and PIN in person. The app never shows the PIN again. The kid signs
in on the sign-in page with that nickname and PIN.

### Add another grown-up

Do the same, but choose **Grown-up**. A grown-up's PIN is **6 to 8 numbers**, so it is harder to
guess. A grown-up can open the admin page too.

### If the page shows a message

| Message | What it means | What to do |
|---|---|---|
| "That username is taken. Pick another one." | Someone already has this nickname. Big and small letters count as the same, so `Ola` and `ola` are the same nickname. A nickname a child has asked for (account request) counts too. | Choose another nickname. |
| "Use 3 to 20 letters (a-z), numbers, - or _." | The nickname is too short, too long, or has a space or a letter such as `æ`, `ø` or `å`. | Change the nickname. |
| "The PIN must be 4 to 8 numbers." | A kid's PIN is too short, too long, or has something other than numbers. | Type 4 to 8 numbers. |
| "A grown-up's PIN must be 6 to 8 numbers." | A grown-up's PIN must be longer. | Type 6 to 8 numbers. |
| "The two PINs are not the same. Type them again." | The two PIN boxes do not match. | Type the PIN again in both boxes. |

The page puts the cursor in the first box that needs a fix.

## See all users

Open the admin page. **Users** lists everyone, sorted by nickname. Each user shows:

- the nickname,
- **Role**: **Kid** or **Grown-up**,
- **Language**: English or Norsk (bokmål),
- **Created**: the date the account was made.

PINs are never shown. The app does not keep them in a form anyone can read.

## Edit a user

<!-- TODO(tech-writer): replace with real steps (ENH-0008). -->

*Planned (ENH-0008), not in the app yet.*

You will be able to change a user's username, PIN, role and language.

**Reset a forgotten PIN:** edit the user and set a new PIN. This signs the user out on all their
devices. Tell them the new PIN.

## Delete a user

<!-- TODO(tech-writer): replace with real steps (ENH-0008). -->

Deleting a user also deletes their sessions and all their game progress. This cannot be undone.

You cannot delete yourself, and you cannot delete the last admin.

## Approve or reject account requests

Kids can ask for an account on the sign-in page (**No account? Ask for one**). Each request has
a nickname, a PIN they chose (stored hashed, so you never see it) and a language.

1. Open the admin page. See [Open the admin page](#open-the-admin-page).
2. Find **Requests (N)**. N is how many requests wait. Each row shows the nickname, the language
   and when the kid asked.
3. Choose:
   - **Approve:** the app creates a kid account with that nickname, PIN and language. The page
     says "ola_99 can now sign in." The kid signs in with the PIN they chose.
   - **Reject:** the page asks "Reject the request from ola_99?". Tap **Yes, reject** to delete
     the request, or **Cancel**. The kid can ask again.

| You see | What it means |
|---|---|
| "No requests waiting." | Nothing to do. |
| "That request was already handled. The list is up to date now." | Another grown-up (or another tab) answered it first. |
| "Someone already has the name ola_99. Reject this request; the kid can ask again with another nickname." | The nickname was taken after the kid asked. Reject it. |

Good to know:

- A request disappears after 30 days if nobody answers it.
- At most 20 requests can wait at the same time. Then kids see "Too many requests are waiting.
  Ask a grown-up." Approve or reject old ones to make room.
- One device can send at most 3 requests per hour.
- Until you approve, the kid cannot sign in. They see "Wrong username or PIN".

## If a child is locked out

When a child types the wrong PIN too often, the app pauses sign-in for a while. The page says
"Too many tries. Wait … minutes and try again.", with the minutes that are left.

There are two kinds of pause:

- **For one nickname.** After 5 wrong PINs for the same nickname within 15 minutes, that
  nickname is paused for 15 minutes.
- **For one nickname, for the day.** After 10 wrong PINs for the same nickname within 24 hours
  (even with breaks in between), that nickname is paused for 24 hours. The child sees "Too many
  tries today. Ask a grown-up to unlock your account, or try again tomorrow." A correct sign-in
  starts the count again. This stops someone from slowly guessing a child's PIN.
- **For one device or internet connection.** After 20 wrong sign-ins from the same device or
  connection within 15 minutes, with any nicknames, sign-in from that connection is paused for
  15 minutes. At home, all your devices often share one internet connection, so this pause can
  stop the whole family.

Good to know:

- The pause ends by itself (after 15 minutes, or 24 hours for the daily pause).
- Trying again during the pause does not make it longer.
- The user list shows **Locked (… min)** next to a paused child, or **Locked (… h)** for the
  daily pause.

**What you can do:** press **Unlock** next to the child on the admin page. It ends both pauses
(the 15-minute one and the daily one) at once, and the child can sign in straight away. If the
child forgot their PIN, give them a new one with **Edit**; that also ends both pauses. If a
child's nickname is paused again and again while nobody is using it, someone may be guessing:
consider giving the child a new nickname or a longer PIN.

For the technical details, see the [runbook](runbook.md#login-is-rate-limited).

## I forgot my PIN

This is for your own grown-up PIN. You choose a new one yourself with a one-time code.

1. Tell the person who runs the app (the Scrum Master) that you forgot your PIN. They send you
   a link and a code.
2. Open the link. It ends in `/setup`.
3. Type the code. Small or capital letters both work, and dashes or spaces are optional.
4. Type your usual username, the one you sign in with.
5. Choose a new PIN of 6 to 8 numbers, and type it again in the second box.
6. Press **Save and sign in**.

You land on the home page, signed in. On every other phone, tablet or computer you are now
signed out. Sign in there again with the new PIN.

Good to know:

- If the page says **"That code doesn't work. Ask for a new one."**, ask for a new code. A code
  works once, for 24 hours.
- Use your own username. A child's username does not work here.
- If you type a username that nobody has yet, the app makes a **new** grown-up account with that
  name. Your old account stays as it was, with the old PIN.
- After 5 wrong codes, the page pauses for 15 minutes. Wait, then try again.
- Your language stays as it was.
- If your username was paused after too many wrong PINs, the pause ends when you save the new
  PIN.

A child who forgot their PIN cannot get a new one yet. Setting a new PIN for a child is planned
(ENH-0008, see [Edit a user](#edit-a-user)).

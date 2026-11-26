# Admin guide

For the parent who manages accounts.

> **Status: stub.** The admin console is planned in ENH-0007, ENH-0008 and ENH-0009. Those items
> are not refined yet. This guide follows the API design in
> [architecture.md](architecture.md#2-api-surface-v1). Screen names and buttons are TODO until the
> console exists.

## Before you start

- You need an account with the role **admin**.
- You make the first admin account yourself, on the `/setup` page, with a one-time code you get
  from the team. See [runbook: create the first admin](runbook.md#parent-create-the-grown-up-account).
- The admin console is only for admins. The server checks this on every request.

## Rules for usernames and PINs

| Field | Rule |
|---|---|
| Username | 3 to 20 characters: `a-z`, `0-9`, `-`, `_`. Stored in lowercase. Must be unique. |
| PIN | Children (`learner`): 4 to 8 digits. Grown-ups (`admin`): 6 to 8 digits. |
| Role | `learner` or `admin` |
| Language | English (`en`) or Norwegian bokmål (`nb`) |

Use nicknames, not real names. The app is designed to store no personal data.

## Open the admin console

<!-- TODO(tech-writer): describe how to reach the console once ENH-0007 is built. -->

## Create a user

<!-- TODO(tech-writer): replace with real steps (ENH-0007). -->

1. In the admin console, open the user list.
2. Choose to add a user.
3. Enter username, PIN, role and language.
4. Save.

Give the child their username and PIN in person.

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

<!-- TODO(tech-writer): replace with real steps (ENH-0009). -->

Children can ask for an account from the sign-in page. Each request has a username, a PIN they
chose (stored hashed, so you never see it) and a language.

- **Approve:** the app creates a user with that username, PIN and language. The child can sign in
  straight away with the PIN they chose.
- **Reject:** the request is deleted.

Good to know:

- Requests expire after 30 days.
- At most 20 requests can wait at the same time. Approve or reject old ones to make room.
- Until you approve, the child sees "Wrong username or PIN" if they try to sign in.

## If a child is locked out

When a child types the wrong PIN too often, the app pauses sign-in for a while. The page says
"Too many tries. Wait … minutes and try again.", with the minutes that are left.

There are two kinds of pause:

- **For one nickname.** After 5 wrong PINs for the same nickname within 15 minutes, that
  nickname is paused for 15 minutes.
- **For one device or internet connection.** After 20 wrong sign-ins from the same device or
  connection within 15 minutes, with any nicknames, sign-in from that connection is paused for
  15 minutes. At home, all your devices often share one internet connection, so this pause can
  stop the whole family.

Good to know:

- The pause ends by itself after 15 minutes.
- Trying again during the pause does not make it longer.

**What you can do today:** wait 15 minutes with the child. There is no way yet to end a pause
early or to give a child a new PIN.

**Planned (ENH-0008), not in the app yet:** an **Unlock** button to end a pause early, and setting
a new PIN for a child who forgot theirs. These will be in the admin pages, which are not built
yet (see [Edit a user](#edit-a-user), planned).

For the technical details, see the [runbook](runbook.md#login-is-rate-limited).

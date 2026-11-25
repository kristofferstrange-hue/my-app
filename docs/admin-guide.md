# Admin guide

For the parent who manages accounts.

> **Status: stub.** The admin console is planned in ENH-0007, ENH-0008 and ENH-0009. Those items
> are not refined yet. This guide follows the API design in
> [architecture.md](architecture.md#2-api-surface-v1). Screen names and buttons are TODO until the
> console exists.

## Before you start

- You need an account with the role **admin**.
- The first admin is created with a script, not in the app. See
  [runbook: create the first admin](runbook.md#create-the-first-admin).
- The admin console is only for admins. The server checks this on every request.

## Rules for usernames and PINs

| Field | Rule |
|---|---|
| Username | 3 to 20 characters: `a-z`, `0-9`, `-`, `_`. Stored in lowercase. Must be unique. |
| PIN | 4 to 8 digits |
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

You can change a user's username, PIN, role and language.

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

After 5 wrong PINs in 15 minutes, sign-in for that username is blocked for 15 minutes. Usually
the answer is to wait. If they forgot the PIN, set a new one (see [Edit a user](#edit-a-user)).
For more, see the [runbook](runbook.md#login-is-rate-limited).

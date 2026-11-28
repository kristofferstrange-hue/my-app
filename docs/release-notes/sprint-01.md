# Release notes — Sprint 01

Releases on production: v0.2.0 (2026-11-26), v0.3.0 (2026-11-27), v0.4.0 (2026-11-27) and
v0.5.0 (2026-11-28).

Live app: <https://skillquest.eikeli.workers.dev>

## What's new for you and the kids

SkillQuest is now a real place for the kids to sign in and play. Here is what you can do today.

**For the kids**

- **Sign in with a nickname and a PIN.** The app remembers them on that device for 30 days, so
  they don't have to sign in every time. They can sign out whenever they want.
- **See their own games.** After signing in, each kid gets a home page that says hello and shows
  their games as big cards. Each card shows their level and points, or "New!" if they haven't
  played it yet.
- **Play the first game, "Tell the time"** (in Norwegian: "Lær klokka"). The game shows a clock
  with hands, and the kid picks the right time out of 4 answers. A round has 10 questions. Each
  right answer gives 10 points (XP). With 8 or more right in a round, they go up a level:
  - Level 1: whole hours ("three o'clock")
  - Level 2: half hours ("half past three")
  - Level 3: quarter hours ("quarter past three", "quarter to four")
- **English or Norwegian.** Each kid picks their language on the **Settings** page. The app
  remembers it, even when they sign in on another tablet or computer.
- **Safe PINs.** If someone types the wrong PIN 5 times, sign-in pauses for 15 minutes. This stops
  anyone from guessing a kid's PIN. The pause ends by itself.

**For you, the parent**

- **Your own grown-up account.** You made it once, with a one-time code. Only grown-ups see the
  **Admin** button on the home page.
- **Add the kids.** On the admin page you see everyone who has an account. Add a kid with a
  nickname, a PIN and a language.
- **Forgot your own PIN?** Ask the team for a one-time recovery code and choose a new PIN on the
  `/setup` page. You are then signed out on all other devices.
- **Privacy.** The app stores only a nickname, a scrambled PIN, the language and game progress.
  No real names, no emails, no tracking. The site always uses a secure (https) connection.

**Not there yet**

- You can't yet change a kid's PIN, change their nickname or delete an account. If a kid is
  paused after wrong PINs, wait the 15 minutes. If a kid forgets their PIN, there is no way yet
  to give them a new one; this comes with editing users (ENH-0008).
- Kids can't yet ask for an account themselves. You add them.
- A game round has no "stop" button. Use the browser's back button. A round that isn't finished
  isn't saved.
- Harder clock levels (5 minutes, then any minute), sounds and more games come later.

Step-by-step help: the [user guide](../user-guide.md) and the [admin guide](../admin-guide.md).

## Technical summary

| Version | Date | Commit | Highlights |
|---|---|---|---|
| v0.2.0 | 2026-11-26 | `cc7806d` | Sign-in and lockout, i18n, schema, security baseline, first admin via `/setup` |
| v0.3.0 | 2026-11-27 | `fc33f8b` | Admin console, learning-app plug-in host, PBKDF2 cost decision |
| v0.4.0 | 2026-11-27 | `9524926` | Kids' home page, per-user language, admin recovery codes |
| v0.5.0 | 2026-11-28 | `869d343` | "Tell the time" levels 1-3 on all environments |

Each production deploy passed the release guard and smoke tests (11/11). No migrations were
applied after v0.2.0. Run links are in the [runbook release history](../runbook.md#release-history).

**Platform and data**

- Database schema for accounts, sessions, account requests, sign-in attempts, game progress and
  admin setup codes; `npm run db:seed:local` seeds two local accounts. (TASK-0005)
- Learning-app plug-in contract: one folder per app plus one registry line, with per-app
  progress and results stored server-side. Unknown apps return `APP_NOT_FOUND`. (TASK-0007)
- The `PREVIEW_APPS` / `PREVIEW_ONLY_APP_IDS` mechanism stays for future staging-only previews.
  No app is preview-only today. (ENH-0010)

**Auth and admin**

- Nickname + PIN sign-in with a 30-day sliding session. (ENH-0002)
- Rate limiting: 5 failures per nickname or 20 per client in 15 minutes, then a 15-minute pause.
  (ENH-0003)
- PBKDF2 kept at 10000 iterations after measuring on staging (ADR-0001 Amendment 2). (TASK-0018)
- First admin via a one-time setup code that the production deploy creates only while there is
  no admin (ADR-0003). (TASK-0013)
- Admin console `/admin`: list users and create learners and admins, checked server-side.
  (ENH-0007)
- Admin PIN recovery with a one-time recovery code from the manual `admin-access.yml` workflow;
  ends all other sessions. (TASK-0010)

**Security**

- `GET`/`HEAD` over `http://` get a 301 to `https://`; other methods over plain HTTP are refused.
  (BUG-0002)
- Security headers on every response, including a strict CSP and HSTS. (TASK-0008)
- Post-deploy smoke test of the sign-in page in both languages. (TASK-0016)

**UI and i18n**

- English and Norwegian (bokmål), detected from the browser with English as the fallback, and
  switched without a reload. (ENH-0001)
- The language is saved per user on the account (`PATCH /api/me`) and set on `/settings`.
  (ENH-0005)
- Home page with game cards showing level/XP or "New!", plus empty, loading and error states.
  (ENH-0004)
- "Tell the time": rounds of 10, 4 options, server-scored results (forged scores are ignored,
  max 100 XP per round), and a level-up at 8 of 10. Game cards now expose their full text to
  screen readers. (ENH-0010)

**Tooling**

- `scripts/backlog.py` works on the Windows console and writes UTF-8 with LF. (BUG-0001)

**Status and known issues**

- ENH-0010 is still `in-test`. It moves to `done` when the stakeholder confirms a kid has
  played "Tell the time" on the live site. The levels above 3 are not yet split into their own
  items.
- Sprint 01 regression (QA, 2026-11-28): GO, no open S1/S2 bugs; 5 S3 and 3 S4 remain open,
  for example BUG-0010 (language buttons overlap the game title on phones).
- Follow-up: TASK-0028 (QA accounts as CI secrets, so signed-in checks can run against
  staging).

Full list of changes: [CHANGELOG.md](../../CHANGELOG.md).

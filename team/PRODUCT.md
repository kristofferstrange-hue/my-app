# Product

> Filled in by the Scrum Master from the Sprint 0 interview with the human. Do not edit otherwise.

## Vision
**Name:** SkillQuest

An interactive, gamified learning app for kids aged 10–14, built from small, self-contained
"games" (learning apps). Each game trains one skill: math, grammar, telling time on analog and
digital clocks, and so on. The kids choose what to train. The point is to be genuinely educational
while using gamification (points, streaks, levels, rewards) to keep them focused and coming back.

## Target users
- **Learners:** the stakeholder's own kids, aged 10–14. Launch audience is a single family
  (a handful of users).
- **Admin:** the parent (stakeholder). Manages users.

## Must-haves for v1
1. **Login front page:** sign in with a username and a PIN. There is no open self-registration.
2. **Request an account:** a user can submit an account-creation request, which an admin must
   approve before it can log in.
3. **User landing page:** after login, shows the learning apps available to the user.
4. **Language selection:** the UI language is a per-user setting. English and Norwegian (bokmål)
   are supported, and all UI strings and game content are translatable.
5. **Admin console:** the admin can manually create, edit and delete users, and approve or reject
   account-creation requests.
6. **First learning app, "Tell the time":** reading analog and digital clocks, with gamification
   (scoring, progress, levels or rewards). It must be educational, with feedback when an answer
   is wrong.
7. The architecture makes it easy to add new learning apps later (a plug-in style "game" module).

## Non-goals (v1)
- Public sign-up or a multi-family / multi-tenant setup.
- Storing personal data (no email, real names, birth dates, or tracking/analytics of individuals).
- Paid features, ads, and social or chat features.
- Native mobile apps. A responsive web app that works on tablet and phone is enough.
- More than one learning app. Other apps (math, grammar, ...) go to the backlog for later sprints.

## Constraints
- **Hosting:** Cloudflare, **free tier only** (e.g. Pages/Workers + D1/KV). No paid services.
- **Languages:** English and Norwegian UI, selectable per user.
- **Privacy:** no personal data is stored, so GDPR does not apply. PINs must still be stored
  hashed and never in plain text, and logins should be rate-limited.
- **Audience:** children aged 10–14. Use clear, friendly UI, large touch targets, and no external
  trackers.

## How the stakeholder works with the team (standing rule, 2026-11-25)
- The stakeholder is **non-technical**. Requests, bugs and ideas arrive in plain everyday
  language, e.g. "the clock game is too easy for my oldest" or "make it more fun".
- **The team translates them.** The Scrum Master files the request in the stakeholder's own
  words. The tech-lead turns it into proper backlog items with acceptance criteria and estimates.
  The stakeholder is never asked to write tasks, criteria or technical specs.
- **The team translates the other way, too.** A technical challenge, risk or uncertainty that
  needs a human decision is brought to the stakeholder as a plain-language choice. Each choice
  states the options, what each means for the kids, cost and time, and a recommendation.
  Avoid jargon. If a technical term is unavoidable, explain it in one short phrase.
- Anything the stakeholder must do by hand comes as short click-by-click steps. Prefer
  automating it away so the stakeholder doesn't have to do it at all.

## Release policy
**Option B:** auto-release to production when the QA verdict is GO and there are no open S1/S2
bugs. The **first** public production release still needs the human's explicit "go".

## Delivery priority (stakeholder, 2026-12-07)
Ship working apps to the kids first. Documentation is secondary: it is updated afterwards, and
only where it is needed. See "Ship first, docs later" in `team/WORKING_AGREEMENT.md`.

## Public URL / domain
A free Cloudflare subdomain (`*.pages.dev` / `*.workers.dev`) is fine. No custom domain for now.

- Production: `skillquest.<subdomain>.workers.dev`
- Staging: `skillquest-staging.<subdomain>.workers.dev`

## Accounts & secrets provided by the human
| Service | Provided? | GitHub secret name |
|---|---|---|
| GitHub repo | Yes (ready) | – |
| Cloudflare (hosting) | Yes (account ready, token not yet added) | CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID |

# ADR-0003: First admin and admin recovery through one-time setup codes

- **Status:** accepted (amends the "First admin" bullet of ADR-0001)
- **Date:** 2026-11-25
- **Decider:** tech-lead (pipeline parts: devops)

## Context

ADR-0001 planned `npm run admin:create -- --env <env>`: a script that hashes the PIN on the
operator's machine with `PIN_PEPPER` from the shell and inserts the row with `wrangler d1 execute`.
Since the TASK-0001 follow-up, the deploy pipeline generates `PIN_PEPPER` per environment and
nobody knows it. Worker secrets cannot be read back. A PIN hash can therefore only be computed
**inside the Worker**. Production v0.1.0 is live with zero users, and without a bootstrap path
nobody can ever sign in on staging or production.

Constraints:
- The stakeholder is non-technical and should never run commands (stakeholder directive).
- The URL is public (`*.workers.dev`), and the repo is private with one collaborator.
- Agents have no Cloudflare credentials locally. Only CI has `CLOUDFLARE_API_TOKEN`
  (Workers Scripts:Edit, D1:Edit, Account Settings:Read).
- Recovery is needed too (TASK-0010): a forgotten admin PIN, or a pepper rotation.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| A. First-run page that works while zero admins exist, no secret | No commands, no codes | **Rejected.** Anyone who reaches the public URL first (a bot, a curious visitor) becomes admin. Production has had zero admins since v0.1.0, so the window is open now. |
| B. Human creates a GitHub secret `ADMIN_BOOTSTRAP_TOKEN`; Worker accepts it once | Simple Worker check | The human has to make and store a secret by hand. Another long-lived secret to sync to the Worker. Doesn't help recovery without more clicks. |
| C. `workflow_dispatch` with username + PIN inputs; CI calls a Worker admin endpoint | No page needed | Workflow inputs are stored in plain text in the run's event payload. It needs a shared CI-to-Worker secret, and the human has to fill in a GitHub form. |
| D. Local `admin:create` script with the pepper (ADR-0001) | Simple | Impossible on staging/production: nobody holds the pepper. Kept only as the local seed (TASK-0005). |
| **E. One-time setup code: CI generates it and stores only its hash in D1; the parent redeems it on a `/setup` page in the app, where the Worker hashes the chosen PIN** | The pepper never leaves the Worker. No long-lived new secret, nothing for the human to configure. The code is single-use, expires, and only its SHA-256 is stored. The same mechanism covers recovery. The stakeholder only opens a link and types a code. | The code is shown to whoever can read the Actions run (private repo, one collaborator: acceptable). Needs a small table, one route, one page, and one pipeline step. |

## Decision

**Option E.**

- **Code:** 12 random characters from Crockford base32, shown as `XXXX-XXXX-XXXX` (60 bits).
  Input is case-insensitive and ignores dashes and spaces. Only `sha256(normalized code)` is stored,
  in table `admin_setup_codes (code_hash PK, purpose 'bootstrap'|'recovery', created_at, expires_at)`.
  The code lives **24 hours**, is **single-use**, and at most one live code exists per environment
  (generating a new code deletes the others).
- **Generation:** a script (`scripts/admin-code.mjs`, also used by `cf-deploy.mjs`) generates the
  code in memory and inserts the hash with `wrangler d1 execute` (`--local` or `--remote`). The
  hash on the command line is harmless.
  - **Bootstrap, automatic:** after every staging/production deploy, if the environment has
    **zero admins** and no live bootstrap code, the pipeline generates one.
  - **Recovery, on request:** a manual workflow (`admin-access.yml`, `workflow_dispatch`, input
    `environment`) generates a `recovery` code even when admins exist. The Scrum Master triggers
    it with `gh workflow run`. The stakeholder doesn't.
  - **Local:** `npm run admin:code -- --env local` prints a code for local D1.
- **Delivery:** the code is masked in step logs and never echoed there. It goes into the run's
  **job summary** (for the click path) and into a 1-day artifact `admin-setup-code` (so the Scrum
  Master can fetch it with `gh run download` and send it to the stakeholder in plain words, with
  the `/setup` link).
- **Redeeming:** SPA page `/setup` → `POST /api/setup {code, username, pin}`, guarded by the
  normal origin and content-type checks, Zod validation and rate limiting (5 wrong codes per client
  per 15 min, using the ENH-0003 counter helper).
  - `bootstrap` code: creates an **admin** only if zero admins exist. The insert, the "no admin
    exists" check and the code delete run in one D1 batch, so two parallel redeems cannot both win.
  - `recovery` code: if the username is an existing admin, it sets a new PIN and deletes that
    admin's sessions. If the username is free, it creates a new admin. It never touches learners
    and never turns a learner into an admin.
  - The response is the same generic `400 SETUP_INVALID` for a wrong, expired or used code, and
    for a bootstrap code when an admin already exists.
  - Admin PINs must be **6 to 8 digits** (learners: 4 to 8, ADR-0001).
- The Worker logs only "setup code redeemed (purpose, env)", never the code, the PIN or the IP.

## Consequences

- TASK-0006 (`admin:create` for remote envs) is replaced by TASK-0013. The local admin comes from
  `npm run db:seed:local` (TASK-0005) or a local setup code.
- TASK-0010 (recovery) is a small extension of TASK-0013: the `recovery` purpose plus the manual
  workflow.
- Pepper rotation (runbook): rotate → trigger `admin-access.yml` → the admin resets their own PIN
  on `/setup` → the admin resets the kids' PINs in the console (ENH-0008).
- A new workflow file may need the human's approval of an agent permission prompt (as with
  TASK-0012). Fallback: a `workflow_dispatch` input `admin_recovery_code` on the existing deploy
  workflows.
- `/setup` must only be used over HTTPS. BUG-0002 has to ship before the stakeholder redeems a code
  on production.
- Anyone who can read the repo's Actions runs can see a live code for up to 24 h. This is
  acceptable while the repo is private with one collaborator. If that changes, deliver the code
  another way (new ADR).

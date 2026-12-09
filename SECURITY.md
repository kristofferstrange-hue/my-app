# Security policy

SkillQuest is a small learning app for one family's children. We take its security seriously,
because its users are kids.

## Reporting a vulnerability

**Please do not open a public issue, pull request or discussion for a security problem.**

Report it privately instead:

1. Go to the repository's **Security** tab.
2. Click **Report a vulnerability** (GitHub private vulnerability reporting).
3. Describe the problem, the steps to reproduce it, and what an attacker could do with it.

Only the maintainers can see the report. We aim to reply within 7 days and to fix confirmed
problems as soon as we can. We will tell you when a fix is live, and credit you in the release
notes if you want.

## Scope

In scope:

- The code in this repository (the Cloudflare Worker in `src/worker/`, the web app in
  `src/client/`, the GitHub Actions workflows and scripts in `.github/`).
- The production and staging deployments at `*.workers.dev` that this repository builds.

Please **do not**:

- try to sign in to, change or delete accounts that are not yours, or read other users' data;
- run automated scanners, load tests or brute-force attempts against the live sites (they run on
  a free plan with strict limits, and the logins are rate limited);
- use social engineering against the family or the maintainers.

A report that shows the problem with a local copy (`npm run dev`, see `docs/development.md`) is
always the best proof.

## Supported versions

Only the latest release (the newest `v*` tag, deployed to production) gets security fixes.

## Secrets

This repository contains no secrets. Deploy credentials are GitHub Actions secrets, and the
production PIN pepper lives only in Cloudflare. If you think you found a real secret in the code or
the git history, report it privately as above so it can be rotated.

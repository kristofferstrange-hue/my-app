# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

One line per done backlog item, ending with its ID.

## [Unreleased]

### Added

- Architecture overview and stack decision (ADR-0001). (tech-lead, Sprint 0)
- Documentation skeleton: docs index, user guide, admin guide, runbook, contributing guide and
  this changelog. (TASK-0004)
- Local dev environment (Node 22, Vite + Workers + local D1), CI, staging deploy on every merge to
  `main`, and a gated production deploy on Cloudflare (ADR-0002). (TASK-0001)
- Test strategy (`docs/testing.md`) and Playwright e2e, smoke and accessibility harness in `e2e/`.
  (TASK-0003)
- Walking skeleton: SkillQuest hello page, `GET /api/health` (D1 `SELECT 1`, build version,
  `503 degraded` when D1 fails) and the first D1 migration. (TASK-0002)
- Database schema for accounts, sessions, account requests, sign-in attempts, game progress and
  admin setup codes, plus `npm run db:seed:local` with two local test accounts (admin `admin` /
  PIN `123456`, learner `learner` / PIN `1234`). (TASK-0005)
- The app is now in English and Norwegian (bokmål). It picks the language of your browser and
  falls back to English. Switch language with the buttons at the top of the page; the app changes
  at once, without reloading, and remembers your choice on this device. (ENH-0001)

### Fixed

- The backlog tool (`scripts/backlog.py`) no longer crashes on the Windows console, and it writes
  item files as UTF-8 with Unix line endings. (BUG-0001)

### Security

- The site always uses a secure connection: `http://` addresses now redirect to `https://`.
  Forms sent over plain `http://` are refused instead of redirected. (BUG-0002)
- Every page and API response sends security headers, including a strict Content Security
  Policy and HSTS, so browsers block injected scripts and insecure connections. (TASK-0008)

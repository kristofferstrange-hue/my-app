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

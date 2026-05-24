# AGENTS.md

This repository is a Codex-first browser publisher for social platforms.

## Purpose

- Read approved social post queue items
- Open platform compose screens through the browser
- Support low-cost posting flows without depending on paid posting APIs
- Keep review and evidence capture first-class

## Default Entry Point

- Use `ceo` for autonomous work.

## Operating Rules

- Work in English for machine-read instructions and completion rules
- Prefer the smallest safe automation slice
- Keep `review` mode working before `post` mode
- Require evidence for every browser-driven run
- Require human approval before real posting, credential changes, external publishing, or destructive actions

## Source Of Truth

- Runtime code lives in `src/`
- Queue examples live in `queue/`
- Completion rules live in `verification/acceptance-checklist.md`

## Reporting Standard

Final reports should use:

1. `Confirmed`
2. `Unverified`
3. `Residual Risks`
4. `Evidence`

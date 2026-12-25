---
id: R0000D
title: CI workflow
kind: task
status: done
parent: R00008
labels: [infra, ci]
requires:
  - R0000A
  - R0000B
  - R0000C
started: 2026-12-23
finished: 2026-12-23
---

# R0000D: CI workflow

A GitHub Actions workflow that runs on every push and pull request: Decaid sync, type check, lint, unit
tests, build, and end-to-end tests against the mock.

## Done when

The workflow runs on a pull request and reports each step separately.

## Notes

Add an `npm run check` script that runs everything CONTRIBUTING.md asks before a commit (types, lint, formatting, every test), and have CI run the same script.

## Links

- Requires: [R0000A: Formatting and linting](R0000A-j2-formatting-and-linting.md),
  [R0000B: Component and logic test setup](R0000B-16-component-and-logic-test-setup.md),
  [R0000C: End-to-end test setup](R0000C-42-end-to-end-test-setup.md)

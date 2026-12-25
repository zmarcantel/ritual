---
id: R0000C
title: End-to-end test setup
kind: task
status: done
parent: R00008
labels: [infra, testing]
requires:
  - R00009
started: 2026-12-23
finished: 2026-12-23
---

# R0000C: End-to-end test setup

Playwright, set up to drive the built skin against a server given by URL (the mock, or a real Decaid).

## Done when

`npm run e2e` runs an example test against the built skin.

## Links

- Requires: [R00009: Solid, Vite and TypeScript project](R00009-v6-solid-vite-and-typescript-project.md)

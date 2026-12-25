---
id: R0000B
title: Component and logic test setup
kind: task
status: done
parent: R00008
labels: [infra, testing]
requires:
  - R00009
finished: 2026-12-23
---

# R0000B: Component and logic test setup

Test layer 1: Vitest with `@solidjs/testing-library` and fake timers. No server.

## Done when

`npm test` runs an example component test that uses fake timers.

## Links

- Requires: [R00009: Solid, Vite and TypeScript project](R00009-v6-solid-vite-and-typescript-project.md)

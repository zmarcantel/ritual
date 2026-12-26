---
id: R00022
title: Fake Station for component tests
kind: task
status: done
parent: R0001B
labels: [station, testing]
requires:
  - R0001F
  - R00020
started: 2026-12-25
finished: 2026-12-25
---

# R00022: Fake Station for component tests

An in-memory Station with the same interface, whose state tests set directly, for component tests that
need no server.

## Done when

A component test drives a reading and a command through the fake Station.

## Links

- Requires: [R0001F: Machine](R0001F-6r-machine.md), [R00020: Scale](R00020-c8-scale.md)

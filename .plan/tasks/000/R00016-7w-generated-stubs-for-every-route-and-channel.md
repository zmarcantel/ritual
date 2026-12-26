---
id: R00016
title: Generated stubs for every route and channel
kind: task
status: done
parent: R00014
labels: [mock]
requires:
  - R00015
started: 2026-12-25
finished: 2026-12-25
---

# R00016: Generated stubs for every route and channel

The first tier: every REST route and WebSocket channel in the specs answers, from the spec's examples or
from data generated from its schemas. Routes Ritual starts using move to hand-written behaviour.

## Done when

A test calls every route and subscribes to every channel in the specs, and every answer validates.

## Links

- Requires: [R00015: Mock server core](R00015-2j-mock-server-core.md)

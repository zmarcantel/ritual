---
id: R0001A
title: Recorded fixtures
kind: task
status: done
parent: R00014
labels: [mock, testing]
requires:
  - R00015
started: 2026-12-25
finished: 2026-12-25
---

# R0001A: Recorded fixtures

Test layer 3: a tool that records WebSocket streams from a real Decaid (simulated devices, Replay, and
later a real machine), and support in the mock for replaying them, so tests use real curves and timing.

## Done when

A stream recorded from Decaid with simulated devices replays through the mock and validates.

## Links

- Requires: [R00015: Mock server core](R00015-2j-mock-server-core.md)

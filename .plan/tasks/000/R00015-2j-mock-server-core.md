---
id: R00015
title: Mock server core
kind: task
status: done
parent: R00014
labels: [mock]
requires:
  - R00012
started: 2026-12-23
finished: 2026-12-23
---

# R00015: Mock server core

The REST and WebSocket server, with a virtual clock that tests can step or speed up, and validation of
every response and message against the pinned specs.

Two things make room for fault injection (R0003C):

- Each simulated service calls one hook on every tick, and one just before it sends anything. The core carries out the
  `Outcome` they return, which is described there.
- Each keeps its data in an open `state` object, not in `#private` fields, so that a fault can read and change it.

An error thrown inside the mock fails the test that caused it, and is never sent to Ritual as if Decaid had said it.

The mock must never ship in the skin. It lives in `mock/`, outside `src/`. Lint rejects importing it from the skin's
code, except in tests, and the build fails if anything from `mock/` ends up in the bundle.

## Done when

The mock starts, serves a route and a channel, and an invalid response fails validation in a test.
A build that includes something from `mock/` fails.
A 30-second simulation sends exactly the same messages at 1 ms a tick as at 100 ms a tick.

## Links

- Requires: [R00012: Generated API types](R00012-6t-generated-api-types.md)

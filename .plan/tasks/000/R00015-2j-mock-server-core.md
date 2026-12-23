---
id: R00015
title: Mock server core
kind: task
status: todo
parent: R00014
labels: [mock]
requires: [R00012]
---

# R00015: Mock server core

The REST and WebSocket server, with a virtual clock that tests can step or speed up, and validation of
every response and message against the pinned specs.

Everything it sends goes through one place, so that faults can be injected there later (R0003C).

## Done when

The mock starts, serves a route and a channel, and an invalid response fails validation in a test.

## Links

- Requires: [R00012: Generated API types](R00012-6t-generated-api-types.md)

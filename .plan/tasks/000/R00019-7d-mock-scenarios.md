---
id: R00019
title: Mock scenarios
kind: task
status: done
parent: R00014
labels: [mock, testing]
requires:
  - R00017
  - R00018
  - R0003C
started: 2026-12-25
finished: 2026-12-25
---

# R00019: Mock scenarios

Scriptable scenarios that tests choose by name: a normal shot, channeling, the scale dropping out, an
empty water tank, a machine disconnect.

## Done when

Each scenario has a test that shows it behaves as described.

## From the audits

A machine disconnect doesn't close its channels: they go silent. The scale's channel sends `{"status":"disconnected"}`
instead. See [R0001D](R0001D-76-decaid-transport.md).

## Links

- Requires: [R00017: Simulated machine](R00017-3l-simulated-machine.md),
  [R00018: Simulated scale](R00018-04-simulated-scale.md),
  [R0003C: Mock fault injection](R0003C-t1-mock-fault-injection.md)

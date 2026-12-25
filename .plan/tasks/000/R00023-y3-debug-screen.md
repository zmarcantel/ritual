---
id: R00023
title: Debug screen
kind: task
status: todo
parent: R00001
labels: [station]
requires:
  - R0001F
  - R00020
---

# R00023: Debug screen

A plain screen that stands in for the skin until v0.2.0: live Station readings, capabilities, and buttons
to start and stop a shot. Not designed, and not kept once the real screens exist.

Start only shows on a machine that can be started remotely. Stop always shows.

## Done when

On the mock, the screen shows live readings and runs a shot that stops at weight. With a group head controller there's
no Start button.

## From the audits

Stopping at weight on a DE1 needs Decaid's `tracking` gateway mode, which isn't the default
([R00017](R00017-3l-simulated-machine.md)). Suggested: check the mode on connecting, and ask before changing the user's
setting. Say so when a shot won't stop by weight. To settle with @zach.

## Links

- Requires: [R0001F: Machine](R0001F-6r-machine.md), [R00020: Scale](R00020-c8-scale.md)

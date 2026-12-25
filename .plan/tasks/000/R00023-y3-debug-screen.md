---
id: R00023
title: Debug screen
kind: task
status: done
parent: R00001
labels: [station]
requires:
  - R0001F
  - R00020
started: 2026-12-25
finished: 2026-12-25
---

# R00023: Debug screen

A plain screen that stands in for the skin until v0.2.0: live Station readings, capabilities, and buttons
to start and stop a shot. Not designed, and not kept once the real screens exist.

Start only shows on a machine that can be started remotely. Stop always shows.

In any gateway mode but `tracking`, another screen takes the place of everything. It says that Ritual needs tracking mode and
that the setting applies to every skin, and has a "Switch to tracking" button. This one is kept, and gets its look in v0.2.0.

## Done when

- On the mock, the screen shows live readings and runs a shot that stops at weight. With a group head controller there's
  no Start button.
- In `disabled` and `full` there's only the screen about the mode, and its button leads to the debug screen.

## Links

- Requires: [R0001F: Machine](R0001F-6r-machine.md), [R00020: Scale](R00020-c8-scale.md)

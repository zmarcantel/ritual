---
id: R0004E
title: First-time setup
kind: task
status: done
parent: R00003
labels: [design]
requires:
  - R0004B
started: 2026-12-27
finished: 2026-12-28
---

# R0004E: First-time setup

What someone sees the first time that they open Ritual. If it turns out not to be worth a screen of its own, we revisit it
(@zach, 2026-12-25).

- The switch that stops shots that nothing is watching, on by default ([R0004B](R0004B-9e-don-t-start-a-shot-that-decaid-won-t-follow.md)). It also turns on Decaid's "require
  scale", so this says that it applies to every skin.
- That Ritual needs a scale.
- Tracking mode, if Decaid isn't in it. That screen exists already.

## Done when

A new user ends up with tracking mode and the switch on, having seen what both do, and never sees this again.

## Design

Agreed with @zach, 2026-12-27: one page, "Welcome to Ritual", with a row for each of the three things. What's right already says so.

- **A scale:** which one is connected.
- **Tracking mode:** a button, "Turn on". The button at the bottom can't be used until it's on.
- **Stop a shot that nothing is weighing:** a switch, on to begin with.

Below them: "The last two are settings of Decaid, so they count for every skin."

## Links

- Requires: [R0004B: Never let a shot run that nothing will stop](R0004B-9e-don-t-start-a-shot-that-decaid-won-t-follow.md)

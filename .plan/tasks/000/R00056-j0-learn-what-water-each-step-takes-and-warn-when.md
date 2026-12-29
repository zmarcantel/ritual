---
id: R00056
title: Learn what water each step takes, and warn when there isn't enough for this drink
kind: task
status: in-progress
parent: R00006
labels: [station]
requires:
  - R00054
  - R00055
started: 2026-12-29
---

# R00056: Learn what water each step takes, and warn when there isn't enough for this drink

Ritual says that there isn't enough water for the drink that was picked, before the beans are ground (@zach). It counts what the drink would leave against Block at, so it also warns above Warn at.

## Scope

A moving average, in millimeters of the tank, for each step and its size:

- espresso: for each gram of dose plus yield
- steam: for each ml, which is seconds × flow
- hot water: for each ml
- cleaning: for each kind, such as one flush

It waits for the level to be still, skips a step during which the level went up, and says nothing about a drink until each of its steps has been measured a few times. After the shot, only what's still to come counts.

A tap on the group head still works, and Ritual doesn't stop that shot. Cleaning is measured too, but never held back.

## Done when

- Against the mock, a drink that would end below Block at replaces the next step with "Add water", and one that wouldn't doesn't.
- A refill in the middle of a step doesn't change the averages.
- On a real DE1, the estimate for a milk drink is close enough to be useful. @zach decides what that is.

## Notes

Built and tested against the mock. It learns from every drink, so @zach's own use measures it too. Two numbers are guesses until R00054: the level counts as still after 3 seconds within 0.3mm, and an estimate shows after three times.

## Links

- Requires: [R00054: Measure the DE1's water level, and what it does at the refill level](R00054-5p-measure-the-de1-s-water-level-and-what-it-does.md),
  [R00055: Warn and block when the water is low](R00055-3l-warn-and-block-when-the-water-is-low.md)
- guide/src/routes/design/water.mdx

---
id: R00054
title: Measure the DE1's water level, and what it does at the refill level
kind: task
status: dropped
parent: R00003
labels: [station]
---

# R00054: Measure the DE1's water level, and what it does at the refill level

Ritual warns about water in millimeters, and learns what each step takes (@zach). The design rests on a few things about the machine that nobody has checked yet.

## Scope

- Whether the machine refuses to start below the refill level, also from the group head.
- What it does when the level gets there in the middle of a shot, or of steaming.
- How still the level is when nothing happens, and how long it moves after a step.
- How many millimeters an espresso, steaming, hot water and a flush take, with at least two yields and two steam flows.

## Done when

- It's been measured on a real DE1, and the numbers are written down here.
- We know whether water follows dose plus yield for espresso, and seconds × flow for steam. If not, @zach decides what to use.
- @zach has chosen what Warn at starts as.

## Notes

How to go about it, in about this order. Ritual's own list under Settings, Water fills in meanwhile, so it can be compared.

- Log the level (`ws/v1/machine/waterLevels`) with the machine idle for a minute, then through all of the rest.
- Three flushes, with 20 seconds between them.
- Two shots into the drip tray or a cup: 18g in and 36g out, and 18g in and 54g out.
- Steam water for 20 seconds at 0.8ml/s, and again at 1.6ml/s.
- 200ml of hot water.
- Set Block at to just above the level. See what the machine says, and whether a tap on Flush starts.
- Set it to 1mm below, and run hot water past it. See whether it stops.
- Set Block at back to 5mm.

Dropped on 2026-12-29: Not needed (@zach, 2026-12-29): Ritual uses Decaid's own refill level, which was seen to block a drink, and it learns from daily use what each step takes.

## Links

- guide/src/routes/design/water.mdx

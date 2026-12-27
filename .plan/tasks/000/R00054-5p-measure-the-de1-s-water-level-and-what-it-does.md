---
id: R00054
title: Measure the DE1's water level, and what it does at the refill level
kind: task
status: todo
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

## Links

- guide/src/routes/design/water.mdx

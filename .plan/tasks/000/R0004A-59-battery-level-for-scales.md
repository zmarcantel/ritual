---
id: R0004A
title: Battery level for scales
kind: task
status: todo
parent: R00002
labels: [design, station]
requires:
  - R0002A
---

# R0004A: Battery level for scales

Shows how full the scale's battery is, so that it doesn't run out unnoticed (@zach). It's hidden for a scale that never says.

The Station has it already: `scale.readings.battery`, in percent, or `undefined`.

**It may be out of date.** With an Acaia, Decaid gets the battery level together with the weight's unit, and stops asking once
it knows the unit. After that it depends on whether the scale sends it by itself. So until we've checked that, show it as a
hint, not as a promise.

## To settle with @zach

- How low is low enough to stand out? Suggested: 20%.

## Done when

- It shows for a scale that says, is hidden for one that doesn't, and stands out when it's low.
- On @zach's Acaia Lunar, we know whether the level changes while it stays connected. If it doesn't, that's reported to
  Decaid, and the screen doesn't suggest that it's up to date.

## Links

- Requires: [R0002A: Layout shell](R0002A-2v-layout-shell.md)

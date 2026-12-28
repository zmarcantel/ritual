---
id: R0004A
title: Battery level for scales
kind: task
status: done
parent: R00003
labels: [design, station]
assignees: [zach]
requires:
  - R0002A
started: 2026-12-26
finished: 2026-12-28
---

# R0004A: Battery level for scales

Shows how full the scale's battery is, so that it doesn't run out unnoticed (@zach). It's hidden for a scale that never says.

The Station has it already: `scale.readings.battery`, in percent, or `undefined`.

**It may be out of date.** With an Acaia, Decaid gets the battery level together with the weight's unit, and stops asking once
it knows the unit. After that it depends on whether the scale sends it by itself. So until we've checked that, show it as a
hint, not as a promise.

## Done when

- It shows for a scale that says, is hidden for one that doesn't, and stands out at 20% or less (@zach).
- On @zach's Acaia Lunar, we know whether the level changes while it stays connected. If it doesn't, that's reported to
  Decaid, and the screen doesn't suggest that it's up to date.

## Notes

The design is agreed (@zach): the reading turns yellow at 20% or less, and the panel under the top bar has the percentage. See "When something needs attention" and "Machine and devices" in guide/src/routes/design/shell.mdx.

The Lunar's battery level has been working fine on @zach's machine (@zach, 2026-12-28).

## Links

- Requires: [R0002A: Layout shell](R0002A-2v-layout-shell.md)

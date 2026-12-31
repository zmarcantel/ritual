---
id: R0006C
title: Read exact values off a shot's chart
kind: task
status: done
parent: R000AD
assignees: [zach]
requires:
  - R0002F
started: 2026-12-31
finished: 2026-12-31
---

# R0006C: Read exact values off a shot's chart

Drag a finger across a shot's chart and read exact numbers at that moment: the second, pressure, flow and weight, with the last shot's
beside them if it's drawn too. Asked for by @zach, 2026-12-27.

## Scope

- A line follows the finger, and the numbers belong to the nearest sample.
- On the summary and in the list of shots. Not while a shot pours, when the chart moves by itself.
- Also with a mouse, and with the arrow keys.

## Notes

The chart is our own SVG, without a library, and that stays so for now: this is small, and a library would have to be bent to the
design. Look again, starting with uPlot, when there's a need for zooming, many kinds of chart, or thousands of points, such as trends
over months. `ShotChart` is the only place that would change.

Moved out of v0.6.0, to be done some time after it (@zach, 2026-12-30).

## Done when

- The numbers are those of the samples, tested against a recorded shot.
- @zach has tried it on the iPad mini.

## Links

- Requires: [R0002F: Live shot chart](R0002F-h3-live-shot-chart.md)

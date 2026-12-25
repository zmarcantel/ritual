---
id: R00020
title: Scale
kind: task
status: done
parent: R0001B
labels: [station]
requires:
  - R0001E
started: 2026-12-25
finished: 2026-12-25
---

# R00020: Scale

The scale: weight, flow, tare, and connection state.

It's the one scale that Decaid uses for a shot. Others can be connected, and are only in the list of devices.

It counts as quiet after 6 seconds, not 3 as the machine does: Decaid gives newer Acaias 5 seconds of silence before it
disconnects them. To check on @zach's Acaia Lunar: how often it reports when nothing changes, and whether its battery
level keeps up to date. Decaid's code suggests that it may only be read when the scale connects.

## Done when

Against the mock, weight and flow update during a shot, and tare works.

## Links

- Requires: [R0001E: Station, connection and capabilities](R0001E-i3-station-connection-and-capabilities.md)

---
id: R0001F
title: Machine
kind: task
status: done
parent: R0001B
labels: [station]
requires:
  - R0001E
started: 2026-12-25
finished: 2026-12-25
---

# R0001F: Machine

The machine: state, live readings (temperatures, pressure, flow), water level, the loaded profile and shot
settings, and commands (brew, stop, steam, hot water, flush, sleep, wake).

It also says whether the machine can be started remotely. With a group head controller (`GHC` in Decaid's machine info), a
remote start only arms the machine, and the user has to tap the group head. A remote stop always works, and so do sleep and
wake. Decaid's notes say that this covers "espresso and other dangerous operations" without listing them. Decent's older app,
de1app, asks for a tap for espresso, steam, hot water and flush alike, so it's one answer for the whole machine. @zach agreed,
2026-12-25. Without word from the machine, it's taken to need the tap.

Decaid can't read the profile back from the machine. It announces its workflow, whose profile it gives to the machine, on
`ws/v1/app/events`.

A machine that's heating reports `idle` with the substate `preparingForShot`, never `heating`. So "ready" is `idle` with
the substate `idle`. A DE1 is ready about 10 °C below its target, so the temperature alone doesn't tell.

## Done when

Against the mock, every reading updates reactively and every command changes the machine's state. Tests show which
operations can be started remotely, with a group head controller and without one.

## Links

- Requires: [R0001E: Station, connection and capabilities](R0001E-i3-station-connection-and-capabilities.md)

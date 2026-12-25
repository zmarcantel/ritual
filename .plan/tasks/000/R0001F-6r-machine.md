---
id: R0001F
title: Machine
kind: task
status: todo
parent: R0001B
labels: [station]
requires:
  - R0001E
---

# R0001F: Machine

The machine: state, live readings (temperatures, pressure, flow), water level, the loaded profile and shot
settings, and commands (brew, stop, steam, hot water, flush, sleep, wake).

It also says which operations can be started remotely. On a machine with a group head controller (`GHC` in Decaid's
machine info), a remote start only arms the machine, and the user has to tap the group head. A remote stop always
works. Decaid's notes say this covers "espresso and other dangerous operations" without listing them, so check steam,
hot water and flush before relying on it.

A machine that's heating reports `idle` with the substate `preparingForShot`, never `heating`. So "ready" is `idle` with
the substate `idle`. A DE1 is ready about 10 °C below its target, so the temperature alone doesn't tell.

## Done when

Against the mock, every reading updates reactively and every command changes the machine's state. Tests show which
operations can be started remotely, with a group head controller and without one.

## Links

- Requires: [R0001E: Station, connection and capabilities](R0001E-i3-station-connection-and-capabilities.md)

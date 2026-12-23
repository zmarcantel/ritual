---
id: R0001F
title: Machine
kind: task
status: todo
parent: R0001B
labels: [station]
requires: [R0001E]
---

# R0001F: Machine

The machine: state, live readings (temperatures, pressure, flow), water level, the loaded profile and shot
settings, and commands (brew, stop, steam, hot water, flush, sleep, wake).

## Done when

Against the mock, every reading updates reactively and every command changes the machine's state.

## Links

- Requires: [R0001E: Station, connection and capabilities](R0001E-i3-station-connection-and-capabilities.md)

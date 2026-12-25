---
id: R0001E
title: Station, connection and capabilities
kind: task
status: todo
parent: R0001B
labels: [station]
requires:
  - R0001C
  - R0001D
---

# R0001E: Station, connection and capabilities

The `Station` itself: connecting, the list of devices, and reading capabilities again after every
connection (they can change between sessions).

A capability is an extra that the machine itself has, rather than something Decaid does for it. So a missing one never
hides something that Decaid does itself, such as waking the machine on a schedule or stopping at a weight.

## Done when

Against the mock, the Station connects, lists devices, and updates capabilities when the mock switches
between a DE1 and a Bengle.

## Links

- Requires: [R0001C: Station API design](R0001C-75-station-api-design.md),
  [R0001D: Decaid transport](R0001D-76-decaid-transport.md)

---
id: R0001E
title: Station, connection and capabilities
kind: task
status: done
parent: R0001B
labels: [station]
requires:
  - R0001C
  - R0001D
started: 2026-12-25
finished: 2026-12-25
---

# R0001E: Station, connection and capabilities

The `Station` itself: connecting, the list of devices, and reading capabilities again after every
connection (they can change between sessions). The guide's page on the Station has the design.

A capability is an extra that the machine itself has, rather than something Decaid does for it. So a missing one never
hides something that Decaid does itself, such as waking the machine on a schedule or stopping at a weight.

Ritual only works in Decaid's `tracking` gateway mode. In `disabled` and `full` the connection is `wrongMode`, with no
devices, and a way to switch that Ritual only uses when asked. Decaid doesn't announce a change of mode, so the Station asks on
connecting, when Ritual comes back on screen, and now and then in between.

## Done when

- Against the mock, the Station connects, lists devices, and updates capabilities when the mock switches between a DE1 and
  a Bengle.
- In each of the other modes, the connection is `wrongMode`. Switching to tracking makes it `ready`, and so does changing it
  in Decaid.

## Links

- Requires: [R0001C: Station API design](R0001C-75-station-api-design.md),
  [R0001D: Decaid transport](R0001D-76-decaid-transport.md)

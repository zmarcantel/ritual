---
id: R0004D
title: The mock's scale is gone while the machine sleeps
kind: task
status: done
parent: R00014
labels: [mock]
started: 2026-12-25
finished: 2026-12-25
---

# R0004D: The mock's scale is gone while the machine sleeps

When the machine goes to sleep, Decaid disconnects the scale, unless its setting `scalePowerMode` says otherwise. It looks for
it again 3 seconds after the machine wakes up. Seen on a real Decaid 0.9.5 on 2026-12-25, where it took 3.2 seconds.

The mock does the same, for a DE1. Only the default mode is imitated. With a Bengle, Decaid doesn't look for a scale again,
because that has its own, which the mock doesn't have yet.

## Done when

The mock's scale goes and comes back as Decaid's does, and a shot in between doesn't stop at its weight.

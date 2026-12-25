---
id: R00018
title: Simulated scale
kind: task
status: todo
parent: R00014
labels: [mock]
requires:
  - R00015
  - R00044
---

# R00018: Simulated scale

Hand-written scale behaviour: weight that rises during a shot, flow, tare, and connection state.

## Done when

During a simulated shot, the scale's weight follows the machine, and tare works.

## Spec deviations

To add with this service ([how](R00044-1t-spec-deviations-in-the-mock.md)). Checked in Decaid's source at v0.9.5:

- The scale's times are local, without a zone, on both of its channels.
- An unknown scale's channel sends `{"error": "Scale not found: …"}`, and then closes.
- Taring without a scale answers 500, not the 404 that the spec lists.
- Tare and the timer commands answer `null`, where the spec has no body.

## Links

- Requires: [R00015: Mock server core](R00015-2j-mock-server-core.md),
  [R00044: Spec deviations in the mock](R00044-1t-spec-deviations-in-the-mock.md)

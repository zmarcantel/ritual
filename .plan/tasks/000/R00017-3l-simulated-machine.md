---
id: R00017
title: Simulated machine
kind: task
status: done
parent: R00014
labels: [mock]
requires:
  - R00015
  - R00044
finished: 2026-12-24
---

# R00017: Simulated machine

Hand-written machine behaviour: state changes, heating, and a shot that follows the profile and stops at
the target weight. It can act as a plain DE1 or a Bengle, which report different capabilities.

## Done when

On the virtual clock, a shot runs through its phases and stops at weight, for both a DE1 and a Bengle.

## From the audits

A plain DE1 doesn't stop at the target weight. Decaid stops it, and only in some gateway modes. A Bengle stops itself.

| Gateway mode | During a shot on a DE1 |
| --- | --- |
| `full` | Nothing in Decaid stops at the weight |
| `tracking` | Decaid stops it, and the skin stays on screen |
| `disabled`, the default | Decaid stops it, but opens its own shot screen over the skin |

- The target weight and the profile come from the workflow (`PUT /api/v1/workflow`), not from the machine's profile.
- If the scale is lost, stopping by weight is off for the rest of that shot, even if it comes back.
- As suggested, a simulated Decaid stops the DE1's shot, not the simulated machine, in all three modes. For @zach to
  review.
- **A machine that's heating reports `idle` with the substate `preparingForShot`**, never `heating`.
- Calibration, settings, firmware and the cup warmer aren't simulated until Ritual uses them.

## Spec deviations

To add with this service ([how](R00044-1t-spec-deviations-in-the-mock.md)). Checked in Decaid's source at v0.9.5:

- The machine's times are local, without a zone, in its snapshot and its state. So are shot state's, though the spec
  only says so in words.
- Without a machine, all of the machine's routes answer 500, with `{"error": "DeviceNotConnectedException: machine not connected"}`.
  Some routes list the 500 without a body, and nine don't list it. The live channels stay open and silent, as documented.
- The specs leave out states. For the channels: `busy`, `schedIdle`, `steamRinse`, `calibration`, `selfTest`, `airPurge`,
  `fwUpgrade`, and every `error…` substate. For REST, only `schedIdle`. Both misspell `cleaningGroup`, and the channels list
  `transportMode`, which Decaid doesn't have.
- A workflow has an `id`, and `null` for a step without an `exit` or a `limiter`. The spec has neither.
- Commands that set the state, profile and shot settings answer `null`, where the spec has no body.

## Links

- Requires: [R00015: Mock server core](R00015-2j-mock-server-core.md),
  [R00044: Spec deviations in the mock](R00044-1t-spec-deviations-in-the-mock.md)

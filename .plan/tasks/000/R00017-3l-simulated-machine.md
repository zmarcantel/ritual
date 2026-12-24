---
id: R00017
title: Simulated machine
kind: task
status: todo
parent: R00014
labels: [mock]
requires: [R00015]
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
- Suggested: a simulated Decaid stops the DE1's shot, not the simulated machine, in all three modes. To settle with @zach.

## Links

- Requires: [R00015: Mock server core](R00015-2j-mock-server-core.md)

---
id: R00045
title: Report the spec deviations to Decaid
kind: task
status: todo
parent: R0000F
labels: [decaid]
requires:
  - R00044
  - R00017
  - R00018
---

# R00045: Report the spec deviations to Decaid

The mock lists every way we know of that Decaid differs from its specs, in `mock/deviations.ts`. Decaid's developers don't
know about them yet: each is still `unreported`. They'd fix either the spec or Decaid, and we could then delete ours.

## Scope

- Check each one again in Decaid's newest source first, as it may be fixed already.
- Draft the issues, grouped so that each is about one thing, such as the sensors. **@zach approves the final text of each
  before it's posted**, and is its only author.
- Change `unreported(…)` to `reported(issue)` in the mock.
- Follow up on the answers. If we offer a fix, that's a task of its own.

The deviations that come with the machine and the scale are included. Those of later services are reported as they're
found.

Two things aren't in the mock, because what Decaid sends is allowed, but they're worth reporting:

- `PUT /api/v1/scale/tare` lists a 404 that's never sent.
- The specs have a machine state `heating`, but no machine reports it: a heating one is `idle`, `preparingForShot`.

## Done when

Every deviation in the mock is `reported`, with its issue number.

## Links

- Requires: [R00044: Spec deviations in the mock](R00044-1t-spec-deviations-in-the-mock.md),
  [R00017: Simulated machine](R00017-3l-simulated-machine.md), [R00018: Simulated scale](R00018-04-simulated-scale.md)

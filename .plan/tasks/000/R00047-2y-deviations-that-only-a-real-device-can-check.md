---
id: R00047
title: Deviations that only a real device can check
kind: task
status: done
parent: R00014
labels: [mock, decaid]
requires:
  - R00044
started: 2026-12-25
finished: 2026-12-25
---

# R00047: Deviations that only a real device can check

Some of what Decaid does only shows with a real machine or sensor: its simulated ones don't warm up, for example. No
automatic test can notice when such a deviation is gone, so someone has to look, and we have to remember to ask.

## Design

Every deviation has a `recheck`, or it doesn't compile:

- `simulated`: Decaid's simulated devices show it, so the tests against real Decaid check it
  ([R00025](R00025-s5-smoke-tests-against-real-decaid.md)).
- `realDevice`: it needs real hardware. It holds the steps to follow, where it is in Decaid's source, and the last check:
  on which Decaid, and whether on a device or by reading the source.

A check counts for one Decaid release. When we pin another, it's due again.

- `npm run decaid:manual` lists what's due, and fails if anything is.
- **A Ritual release has to pass it.** Reading Decaid's source counts, so a release never needs a machine.
- **A Decaid update doesn't.** Its pull request only lists what's due
  ([R00013](R00013-h3-nightly-decaid-update-pull-request.md)).

## Done when

Every deviation says how it's checked, the command lists what's due after another release is pinned, CI runs it for a
release, and the guide explains how to do a check.

## Links

- Requires: [R00044: Spec deviations in the mock](R00044-1t-spec-deviations-in-the-mock.md)

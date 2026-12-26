---
id: R00001
title: "Release: v0.1.0 (Foundations)"
kind: milestone
status: todo
requires:
  - R00045
  - R0004C
---

# R00001: Release: v0.1.0 (Foundations)

Everything under the skin works and is proven, before any design work starts. There is no real skin
yet: a plain debug screen stands in for it.

v0.1.0 delivers the project, the pinned Decaid API and its generated types, a mock Decaid that covers the
whole API, the `Station` model (the only thing the UI will ever talk to), all four layers of testing, CI,
and the first pages of the developer guide.

## Done when

- On the mock **and** on a real Decaid with simulated devices in CI, the debug screen shows live Station
  readings, starts a shot, and the shot stops at the target weight.
- CI is green, and the nightly Decaid update job has run at least once.
- The developer guide covers setup, the Station, the mock and testing, and Decaid pinning.

## Notes

Suggested order: the project and Decaid pinning first, since the mock and the Station both build on the
generated types. The mock and the Station can then go in parallel. The real-Decaid tests come last,
once there is a Station and a debug screen to drive.

## Links

- Requires: [R00045: Report the spec deviations to Decaid](R00045-2d-report-the-spec-deviations-to-decaid.md),
  [R0004C: Report that Decaid misses a shot started right after another](R0004C-16-report-that-decaid-misses-a-shot-started-right.md)

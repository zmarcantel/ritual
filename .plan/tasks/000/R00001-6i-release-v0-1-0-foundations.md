---
id: R00001
title: "Release: v0.1.0 (Foundations)"
kind: milestone
status: done
finished: 2026-12-26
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

**There's no release of 0.1.0** (@zach, 2026-12-26): it would only be a debug screen. All of its work is done, and it goes out with v0.2.0.

## Links

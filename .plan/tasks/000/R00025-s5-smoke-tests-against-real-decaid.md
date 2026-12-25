---
id: R00025
title: Smoke tests against real Decaid
kind: task
status: todo
parent: R00001
labels: [testing, ci, decaid]
requires:
  - R00023
  - R00010
  - R0000D
---

# R00025: Smoke tests against real Decaid

Test layer 4: a GitHub Actions job downloads the pinned Linux AppImage, runs it under `xvfb-run` with
Ritual's build, turns on the simulated machine and scale through `POST /api/v1/settings`, connects, and
runs smoke tests. It runs in real time, so it runs nightly and before a release, not on every push.

## Done when

The job passes on a schedule, and can be started by hand before a release.

## From the audits

Turning on the simulated devices isn't enough. According to Decaid's source, the job also has to:

- start Decaid with `--bypass-onboarding` and `--skin-path=<dist>`
- set `gatewayMode` to `tracking`, and a target yield in the workflow
- call `POST /api/v1/devices/scan` afterwards
- turn on the simulated `machine` or `bengle`, not both

It should also check each spec deviation ([R00044](R00044-1t-spec-deviations-in-the-mock.md)) whose `recheck` is
`simulated`, and fail when one is gone. The others need a real device ([R00047](R00047-2y-deviations-that-only-a-real-device-can-check.md)).

## Links

- Requires: [R00023: Debug screen](R00023-y3-debug-screen.md), [R00010: Decaid lock file](R00010-5s-decaid-lock-file.md),
  [R0000D: CI workflow](R0000D-g5-ci-workflow.md)

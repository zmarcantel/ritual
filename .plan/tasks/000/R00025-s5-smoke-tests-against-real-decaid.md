---
id: R00025
title: Smoke tests against real Decaid
kind: task
status: done
parent: R00001
labels: [testing, ci, decaid]
requires:
  - R00023
  - R00010
  - R0000D
started: 2026-12-25
finished: 2026-12-26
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
- call `POST /api/v1/devices/scan` afterward
- turn on the simulated `machine` or `bengle`, not both

It should also check each spec deviation ([R00044](R00044-1t-spec-deviations-in-the-mock.md)) whose `recheck` is
`simulated`, and fail when one is gone. The others need a real device ([R00047](R00047-2y-deviations-that-only-a-real-device-can-check.md)).

## Notes

Built on 2026-12-25 as `npm run real`. It passes on @zach's Mac, and in a Linux container with an ARM processor. The GitHub
job itself (`real-decaid.yml`) hasn't run yet, because it has to be pushed first. This task is done once it has passed there.

Found on the way: when the machine goes to sleep, Decaid disconnects the scale, unless `scalePowerMode` says otherwise. It
took more than 3 seconds to come back after waking. A shot started before that has no weight to stop at. The mock doesn't do
this yet.

Passed on GitHub on 2026-12-26, started by hand and on its schedule: 27 tests against a real Decaid 0.9.5.

## Links

- Requires: [R00023: Debug screen](R00023-y3-debug-screen.md), [R00010: Decaid lock file](R00010-5s-decaid-lock-file.md),
  [R0000D: CI workflow](R0000D-g5-ci-workflow.md)

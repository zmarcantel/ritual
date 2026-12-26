---
id: R00024
title: End-to-end tests against the mock
kind: task
status: done
parent: R00001
labels: [testing]
requires:
  - R00023
  - R00019
  - R0000D
started: 2026-12-25
finished: 2026-12-26
---

# R00024: End-to-end tests against the mock

Test layer 2: Playwright drives the built skin's debug screen against the mock, across the scenarios, in CI.

## Done when

CI runs the scenarios end to end on every pull request.

## From the audits

An installed skin and the API are on different ports ([R0001D](R0001D-76-decaid-transport.md)), so the built skin should be tested that
way too. The mock doesn't send the headers that a browser needs for that (CORS), and Decaid does. The preview server's
port, 4173, also isn't among the origins that the dev proxy allows.

## Links

- Requires: [R00023: Debug screen](R00023-y3-debug-screen.md), [R00019: Mock scenarios](R00019-7d-mock-scenarios.md),
  [R0000D: CI workflow](R0000D-g5-ci-workflow.md)

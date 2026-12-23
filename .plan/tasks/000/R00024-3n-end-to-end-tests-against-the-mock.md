---
id: R00024
title: End-to-end tests against the mock
kind: task
status: todo
parent: R00001
labels: [testing]
requires: [R00023, R00019, R0000D]
---

# R00024: End-to-end tests against the mock

Test layer 2: Playwright drives the built skin's debug screen against the mock, across the scenarios, in CI.

## Done when

CI runs the scenarios end to end on every pull request.

## Links

- Requires: [R00023: Debug screen](R00023-y3-debug-screen.md), [R00019: Mock scenarios](R00019-7d-mock-scenarios.md),
  [R0000D: CI workflow](R0000D-g5-ci-workflow.md)

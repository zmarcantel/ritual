---
id: R00046
title: Follow up on how Decaid shows a warming machine
kind: task
status: todo
parent: R0000F
labels: [decaid]
requires:
  - link:
      url: https://github.com/decentespresso/decaid/issues/1453
      what: "a warming machine is shown as heating"
  - link:
      url: https://github.com/decentespresso/decaid/issues/1396
      what: "its fix (#1406) in a stable release, 0.9.6"
---

# R00046: Follow up on how Decaid shows a warming machine

A DE1 that's warming up reports `idle` with the substate `preparingForShot`, and never `heating`. Decaid's specs and docs
don't say so, and Decaid's own status bar shows a warming machine as a green "idle".

Two issues in Decaid are about this:

- [#1453](https://github.com/decentespresso/decaid/issues/1453), open: the status bar should show a warming machine as
  heating.
- [#1396](https://github.com/decentespresso/decaid/issues/1396), closed: Decaid's countdown aimed at the wrong
  temperature, as a DE1 is ready about 10 °C below its target. The fix was merged in
  [#1406](https://github.com/decentespresso/decaid/pull/1406) on 2026-12-17, for 0.9.6. It also has recordings of a real
  DE1Pro warming up.

## Scope

- See how #1453 is settled, and whether Decaid changes what it reports or only its status bar.
- If what it reports changes, change the mock's deviation `heatingLooksIdle`, and what the Station treats as ready
  ([R0001F](R0001F-6r-machine.md)).
- The specs and docs still list `heating` without saying that a DE1 never sends it. If #1453 doesn't cover that, it's
  part of [R00045](R00045-2d-report-the-spec-deviations-to-decaid.md).

Ritual doesn't have to wait for this: it can already tell a warming machine by its substate.

## Done when

Both are in a stable release that we pin, and the mock and the Station agree with what it reports.

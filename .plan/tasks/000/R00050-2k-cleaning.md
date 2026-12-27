---
id: R00050
title: Cleaning
kind: task
status: done
parent: R00004
labels: [design, station]
started: 2026-12-27
finished: 2026-12-27
---

# R00050: Cleaning

Clean the machine with a cleaning profile, step by step, and choose between several of them.

## Scope

- **Several cleaning profiles**: at least 2, ideally 3, as @zach asked on 2026-12-26. Decaid 0.9.5 comes with three whose
  `beverage_type` is `cleaning`: `cleaning_forward_flush.json`, `Cleaning__Forward_Flush_x5_2.json` and
  `weber_spring_clean.json`, in `assets/defaultProfiles/`.
- **Steps**, such as putting in the blind basket and the detergent, and then the same again with only water.
- **The recipe from before is back afterward.** A cleaning profile is loaded like any other, so otherwise the next coffee would
  be made with it.

A quick flush is in R00030.

## Notes

- Decaid runs these as `espresso`, so the safety in R0004B has to leave them alone. Decaid does too: it doesn't need a scale for
  `cleaning` and `calibrate`, and doesn't save them as shots (`de1_state_manager.dart`).

## Done when

- Against the mock, each of the profiles can be chosen and runs to its end, without a scale.
- The recipe from before is loaded again afterward, also when the cleaning was stopped halfway.

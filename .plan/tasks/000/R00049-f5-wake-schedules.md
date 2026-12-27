---
id: R00049
title: Wake schedules
kind: task
status: done
parent: R00006
finished: 2026-12-27
---

# R00049: Wake schedules

See, add, change and remove the schedules that wake the machine, so that it's warm when it's needed.

## Scope

- **Wake schedules**, through `/api/v1/presence/schedules`: a time, the days, whether it's on, and how long to keep the
  machine awake afterward (`keepAwakeFor`).
- **When it goes to sleep**, through `/api/v1/presence/settings`.
- The mock simulates both, and wakes the machine at the scheduled time on its virtual clock.

Schedules work on every machine, so they don't depend on the `wakeSchedule` capability. That one only says that the
machine can keep the schedule itself. Otherwise Decaid wakes it, and so has to be running.

## Done when

- A schedule made in Ritual wakes the mock's sleeping machine at its time, on a machine with no capabilities.
- The machine stays awake for as long as the schedule says, and then goes to sleep.

## Notes

- After `keepAwakeFor`, Decaid's normal sleep timer still has to run out, so the machine sleeps later than that. The screen has to
  say so. To be checked against Decaid.
- Touches count too, through the heartbeat (R00037): somebody who's using Ritual shouldn't have the machine go to sleep.

Decaid's schedules only repeat, so one for once is a weekly one that Ritual removes afterward. If Ritual isn't opened for a week, it wakes the machine again. Leaving out one day isn't possible.

Built: times with days or for once, how long the machine stays on afterward, and "Sleep after", in the settings under Sleep and Wake.

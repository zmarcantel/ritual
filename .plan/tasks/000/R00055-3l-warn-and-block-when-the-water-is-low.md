---
id: R00055
title: Warn and block when the water is low
kind: task
status: done
parent: R00003
labels: [station, design]
started: 2026-12-29
finished: 2026-12-29
---

# R00055: Warn and block when the water is low

Two settings, both the person's choice (@zach): **Warn at** turns the water yellow, and **Block at** is where no more drinks are made, so that the pump never runs dry.

## Scope

- Block at is Decaid's refill level (`POST /api/v1/machine/waterLevels`), in whole millimeters. It's shared with other skins, and the setting says so.
- Warn at is Ritual's own, and is never below Block at.
- Low, empty (`needsWater`, or at Block at) and their places on the screen.
- No low warning on a machine with a refill kit (`MachineInfo.extra.refillKit`).

## Out of scope

- What a drink takes. That's a task of its own, in v0.4.0.

## Done when

- Against the mock, both settings work, and Block at arrives at the machine and survives a reconnect.
- A machine with a refill kit gives no low warning.

## Notes

Built and tested against the mock, before the measurement (R00054), because @zach asked for it. Warn at starts at 10mm, the prototype's number, until @zach chooses one. Whether Block at really stops the machine still has to be seen.

**Good as it is** (@zach, 2026-12-29). Ritual sets Decaid's own refill level, and @zach has already seen that block a drink. Warn at can be set, and still starts at 10mm.

## Links

- guide/src/routes/design/water.mdx

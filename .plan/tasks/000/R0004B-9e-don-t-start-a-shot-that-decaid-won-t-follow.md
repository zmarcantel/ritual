---
id: R0004B
title: Don't start a shot that Decaid won't follow
kind: task
status: todo
parent: R00003
labels: [station, design]
requires:
  - R0003E
---

# R0004B: Don't start a shot that Decaid won't follow

A shot that starts while Decaid is still settling the last one is missed: Decaid doesn't tare, stop at the target weight, or
save it. So Ritual waits until Decaid is ready for the next.

## Why it's missed

After a stop, Decaid keeps following the shot until the weight settles, for at most 4 seconds. If the machine enters
`espresso` in that time, `_handleTrackingModeForEspresso` in `de1_state_manager.dart` returns, because there's still a
`_currentShotSequencer`. It only looks when the machine's state changes, so it doesn't look again once the last shot is done.

This is from reading the source, in 0.9.5 and on its main branch on 2026-12-25, and our mock does the same. It hasn't been
seen on a real Decaid.

## How

Agreed with @zach on 2026-12-25. We can't control the group head, so there we do what we can.

- **Wait for Decaid, not for a fixed time.** `ws/v1/machine/shotState` says `stopping`, `finished` and `idle`, so the Station
  can tell when the last shot is done.
- **Without a group head controller:** no Start button for espresso until then, with a few words on why.
- **With one:** Ritual can't prevent it. It can hold back "Tap the group head to start" until then. If a shot starts anyway,
  it can say that this one won't stop by itself, and keep the Stop button in reach.
- Steam, hot water and flush don't need to wait: Decaid only follows espresso this way.

## Done when

- Against the mock, espresso can't be started from the screen while the last shot is settling, and can right after.
- With a group head controller, a shot started too early shows that it won't stop by itself.
- The guide says why it waits.

## Links

- Requires: [R0003E: The next thing to do](R0003E-2t-the-next-thing-to-do.md)

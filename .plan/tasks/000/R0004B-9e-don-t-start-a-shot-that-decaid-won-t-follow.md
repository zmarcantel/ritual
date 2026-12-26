---
id: R0004B
title: Never let a shot run that nothing will stop
kind: task
status: todo
parent: R00003
labels: [station, design]
requires:
  - R0003E
---

# R0004B: Never let a shot run that nothing will stop

A shot can start while the machine is ready but Decaid isn't. Then nothing stops it at its weight. So Ritual says when it isn't
ready, and stops a shot that it thinks is wrong.

## When it happens

|                         | The last shot is still settling                 | The scale isn't there                  |
| ----------------------- | ----------------------------------------------- | -------------------------------------- |
| Stops at the weight     | No                                              | No                                     |
| Tared                   | No                                              | No                                     |
| Saved                   | No                                              | Yes                                    |
| How Ritual can tell     | `ws/v1/machine/shotState` is still at `stopping` | There's no scale, or it has gone quiet |

Both were seen on a real Decaid 0.9.5 on 2026-12-25, with simulated devices. With a target of 36 g, they ran to 122 g and
234 g.

- **Settling:** after a stop, Decaid keeps following the shot until the weight settles, for at most 4 seconds. If the machine
  enters `espresso` in that time, `_handleTrackingModeForEspresso` in `de1_state_manager.dart` returns, because there's still a
  `_currentShotSequencer`. It only looks when the machine's state changes, so it doesn't look again.
- **The scale:** Decaid disconnects it while the machine sleeps, and it takes over 3 seconds to come back. Its battery can also
  be empty.

## How

Agreed with @zach on 2026-12-25: two safeties. Ritual is the first, and stops a shot when it thinks that something is wrong,
with the scale or otherwise. If Decaid watches the scale too, that's the fallback.

- **Not ready:** the screen says so, and why, such as "Not ready: waiting for the scale". It takes the place of the Start
  button, or of "Tap the group head to start". It waits for what Decaid says, not for a fixed time.
- **A shot that starts anyway**, at the group head, is stopped at once, and the screen says why.
- **Decaid's fallback** is its setting `blockOnNoScale`, which is off by default. With it, Decaid refuses to start without a
  scale, and stops a shot that began at the group head. It doesn't help while the last shot is settling. It applies to every
  skin.
- Steam, hot water and flush don't need any of this: Decaid only follows espresso this way.

## To settle with @zach

- **When water is already flowing.** Stopping then wastes the coffee, because the puck is wet. Suggested: only stop before
  that, and afterwards say "This shot won't stop by itself", with a big Stop button.
- **Who has a scale.** Suggested: wait for one if Decaid has a `preferredScaleId`, and offer "Brew without the scale" for when
  its battery is empty. With `blockOnNoScale` on, Decaid would refuse that.
- **Whether Ritual offers to turn `blockOnNoScale` on**, or leaves it to Decaid's settings.

To check on @zach's DE1: how long `preparingForShot` lasts, because that's the time there is to stop a shot before the water.

## Done when

- Against the mock, in both cases, espresso can't be started from the screen, and can as soon as Decaid is ready.
- A shot that's started at the group head in either case is stopped, and the screen says why.
- Someone without a scale can make espresso.
- The guide explains both safeties.

## Links

- Requires: [R0003E: The next thing to do](R0003E-2t-the-next-thing-to-do.md)

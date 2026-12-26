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
- **That includes when water is already flowing.** It wastes the puck, but a shot that nobody watches is worse.
- **Decaid's fallback** is its setting `blockOnNoScale`, which is off in a new Decaid. With it, Decaid refuses to start without
  a scale, and stops a shot that began at the group head. It doesn't help while the last shot is settling. It applies to every
  skin, so Ritual says that when it turns it on.
- **One switch for both safeties, on by default**, chosen when Ritual is first set up. Off turns both off: with only Ritual's
  own off, Decaid would still refuse to start.
- **Turning it off is for emergencies**, such as a scale with an empty battery, and Ritual warns about that first: nothing
  will stop a shot at its weight, so you have to.
- **While it's off, the espresso and hot water screens keep saying so**, with a button to turn it back on. Steam and flush don't,
  because they don't use the scale. Otherwise an emergency quietly becomes the normal way.
- **Only espresso is held back or stopped.** Without a scale, hot water still stops by itself, at the machine's own volume or
  time. That's less exact, so its screen says that instead of refusing. Decaid's `blockOnNoScale` isn't about hot water either.

## Ritual needs a scale

Decided with @zach on 2026-12-25, because there's no reliable alternative. Without a scale, Decaid can only stop a shot by the
volume of water that the machine says went through:

- It only does that if there's a volume to stop at. Of the 60 espresso profiles that come with Decaid 0.9.5, 29 have one. With the
  others, the shot runs until the profile ends.
- Some of that water stays in the puck, so it isn't what's in the cup.
- It doesn't work while the last shot is settling either.

To check on @zach's DE1: how long `preparingForShot` lasts, because a shot that's stopped before the water flows costs nothing.

## Done when

- Against the mock, in both cases, espresso can't be started from the screen, and can as soon as Decaid is ready.
- A shot that's started at the group head in either case is stopped, and the screen says why.
- Turning the switch off gives a warning first. Then nothing is stopped or held back, by Ritual or by Decaid.
- The guide explains both safeties.

## Links

- Requires: [R0003E: The next thing to do](R0003E-2t-the-next-thing-to-do.md)

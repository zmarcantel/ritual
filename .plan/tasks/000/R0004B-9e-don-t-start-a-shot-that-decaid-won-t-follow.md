---
id: R0004B
title: Never let a shot run that nothing will stop
kind: task
status: done
parent: R00003
labels: [station, design]
requires:
  - R0003E
started: 2026-12-27
finished: 2026-12-28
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

## When the scale is lost during a shot

Agreed with @zach on 2026-12-25. The mock's scenario `scaleDropsOut` shows it: today, the shot runs to 109 g instead of 36 g.

- **During a shot, count from the last weight that arrived**, whatever the reason it stopped. Decaid only disconnects an Acaia
  after 5 silent seconds, so counting from that would leave the shot unwatched for 7.
- **After about 1 second without a weight, the screen warns that the scale is flaky**, so that a weak battery or a bad
  connection gets noticed.
- **After 2 seconds, Ritual stops the shot**, and says why.
- **If it's back in time, the shot goes on**, and Ritual itself stops it at the target weight if Decaid doesn't any more.

There are two ways to lose it, from Decaid 0.9.5's source (`shot_sequencer.dart`, `acaia_scale.dart`):

| | It goes quiet, but stays connected | It's disconnected |
| --- | --- | --- |
| What Decaid does | After 2 seconds without a weight, it stops looking at the weight. It does again once the next one comes | It doesn't look at the weight again in this shot, even if the scale comes back |
| Who stops the shot, if it's back in time | Decaid, with Ritual as well | Only Ritual |

- An Acaia that's quiet for 5 seconds is disconnected by Decaid. So a short blip is most likely the first kind.
- Ritual only takes a scale for quiet after 6 seconds (`SCALE_QUIET_AFTER_MS`). During a shot the rule above counts instead. Outside
  one, 6 seconds stays, because some scales are slow when nothing changes.

### Estimating the weight meanwhile

Agreed with @zach on 2026-12-25. During those 2 seconds, Ritual works out the weight from the last one and the flow, averaged
over 1 second, and stops the shot if that gets to the target. It's never used for longer than that.

Tried on the original recordings of 15 espresso shots that come with Decaid's source, by hiding the weight at 838 moments of
2 seconds. The flow is the average over some time before that:

| Flow | Typically off by | 95% within | Worst |
| --- | --- | --- | --- |
| No estimate | 4.2 g | 6.6 g | 9.0 g |
| Average over 1 second | 0.4 g | 1.7 g | 3.6 g |
| Average over 2 seconds | 0.4 g | 2.1 g | 3.9 g |
| Average over 4 seconds | 0.5 g | 2.7 g | 5.5 g |

A longer average is worse, because the flow changes during a shot. After 5 seconds without a weight, even the best is 6.5 g
off in 1 of 20.

The flow that Decaid sends is smoothed already. Use that if it does as well as the average over 1 second.

## Ritual needs a scale

Decided with @zach on 2026-12-25, because there's no reliable alternative. Without a scale, Decaid can only stop a shot by the
volume of water that the machine says went through:

- It only does that if there's a volume to stop at. Of the 60 espresso profiles that come with Decaid 0.9.5, 29 have one. With the
  others, the shot runs until the profile ends.
- Some of that water stays in the puck, so it isn't what's in the cup.
- It doesn't work while the last shot is settling either.

To check on @zach's DE1: how long `preparingForShot` lasts, because a shot that's stopped before the water flows costs nothing.

**Cleaning is the exception.** Profiles whose `beverage_type` is `cleaning` or `calibrate` also run as `espresso`, but have no
weight to stop at. None of the safeties here are for them. Decaid's `blockOnNoScale` leaves them alone too
(`_startShotSequencer`). See R00050.

**Not decided: a limit on the volume, as a third safety.** `context.targetWaterVolume` in the workflow sets one for any profile.
Decaid looks at it only when there's no scale, or once it's lost (`shot_sequencer.dart`), so it also works if Ritual itself is gone.
It would have to be generous: too tight, and it ends a good shot during a short blip. It doesn't help while the last shot is
settling.

## Done when

- Against the mock, in both cases, espresso can't be started from the screen, and can as soon as Decaid is ready.
- A shot that's started at the group head in either case is stopped, and the screen says why.
- Turning the switch off gives a warning first. Then nothing is stopped or held back, by Ritual or by Decaid.
- Against the mock, a shot whose scale is gone for longer than 2 seconds is stopped. One whose scale is back sooner stops at its
  weight, for both ways to lose it. The mock gets a scenario for each blip.
- A scale that was lost during a shot gives a warning.
- Against the mock, a shot that gets to its target while the scale is gone is stopped by the estimate.
- The guide explains both safeties.

- Against the mock, a cleaning profile runs without a scale, and isn't held back or stopped.

## Notes

**When nothing lands on the scale, the shot is stopped at once.** Decided with @zach on 2026-12-28: a warning alone doesn't prevent a mess when nobody is there. A switch in the settings, under Brewing, is on by default. Off is for a cup beside the scale, and then the shot stops at about its yield, going by the water. The threshold is 3.3ml of water for each gram of ground coffee, from 197 of @zach's shots of 20 to 22g. A cup that's lifted halfway only gives a warning, and the shot stops at about its yield.

## Links

- Requires: [R0003E: The next thing to do](R0003E-2t-the-next-thing-to-do.md)

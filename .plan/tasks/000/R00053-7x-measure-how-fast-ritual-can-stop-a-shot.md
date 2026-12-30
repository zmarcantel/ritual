---
id: R00053
title: Measure how fast Ritual can stop a shot
kind: task
status: done
parent: R000A6
labels: [station]
started: 2026-12-29
finished: 2026-12-30
---

# R00053: Measure how fast Ritual can stop a shot

# Measure how fast Ritual can stop a shot

Ritual means to stop an espresso that was started by mistake: on a puck that's spent, or on the Milk step while the finished cup or the
pitcher is still on the scale. @zach agreed to the second **as long as it stops essentially at once and can be overridden**, because a fresh
puck must not be ruined. So the time between the tap and the first water on the puck has to be longer than Ritual needs.

## Scope

- How long the machine is in `preparingForShot` before water reaches the puck, warm and right after another shot.
- How long it takes from the tap until Ritual sees it, and from Ritual's stop until the machine stops.
- Whether a puck is still dry after such a stop, by looking at it.
- Whether the next tap then pours a normal shot. R0004C is about shots that Decaid misses when they follow another closely.

## Done when

- It's been measured on a real DE1, at least ten times, and the slowest one is written down.
- If the puck stays dry every time, Ritual stops these shots. If not, @zach decides again: always pouring was the other choice.

## Notes

**From 40 of @zach's recorded shots on the DE1XL** (2026-12-29): the machine is in `preparingForShot` for 0.8s to 6.5s, mostly 4s or more. Pressure passes 0.5bar 1.9s after the start at the earliest. The records begin when Decaid sees the shot, not at the tap. How fast a stop takes effect still isn't known.

**A popup** (@zach's idea, 2026-12-29): Ritual stops the shot, says that it looked like a mistake, and offers to brew it or to go back to the milk. The DE1XL only starts from the group head, so "Brew it" means tapping Espresso once more, and then Ritual lets it pour. Drawn, not settled.

**Built** (2026-12-29), as @zach approved it: only while the milk waits, and only with the finished shot, the pitcher or nothing on the scale. A weight below 0 is nothing too. The mock and a real Decaid with a simulated machine both stop before there's water, and Decaid doesn't save such a shot. What's left is the real machine: tap Espresso with a used puck in it while the milk waits, and look at the time in Decaid's record.

Built, and part of v0.6.0. What's left is a check that needs the release, a real machine or time, so it moved to v0.7.0 (@zach, 2026-12-30).

**Seen to work** on the DE1XL (@zach, 2026-12-30): an espresso that's tapped while the milk waits is stopped. Ten measured tries weren't made.

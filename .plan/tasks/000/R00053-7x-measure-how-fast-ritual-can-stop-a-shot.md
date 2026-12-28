---
id: R00053
title: Measure how fast Ritual can stop a shot
kind: task
status: todo
parent: R00006
labels: [station]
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

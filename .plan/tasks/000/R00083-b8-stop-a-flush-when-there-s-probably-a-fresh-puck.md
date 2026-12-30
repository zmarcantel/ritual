---
id: R00083
title: Stop a flush when there's probably a fresh puck in
kind: task
status: todo
labels: [design]
---

# R00083: Stop a flush when there's probably a fresh puck in

Somebody flushes to warm the cup, and forgets that the portafilter with fresh coffee is already in. Then the water ruins the puck. It happened to @zach on 2026-12-28.

Nothing can feel the portafilter, and Flush is tapped at the machine. But Ritual can guess: once the beans were weighed and Brew is open, there's probably a fresh puck in the machine until the shot starts.

## Scope

- While there's probably a fresh puck, a flush is stopped as soon as Ritual sees it. Then it asks, and the flush can still be done.
- At any other time, a flush just runs.
- Whether the flush can also be made short and gentle beforehand, so that less depends on how fast the stop is.
- Measure with an empty basket how much water still comes out.

## Out of scope

- Steam and hot water, which don't go through the puck.

## Done when

- It's been tried on a real DE1, and how much water gets through is written down.
- A flush without a puck is never in the way.

## Notes

@zach agreed to stopping it and then asking, if the stop is quick enough, and only when there's probably a fresh puck. How the question looks is drawn first.

Moved out of v0.6.0, to be done some time after it (@zach, 2026-12-30).

## Links

- R00053 measures the same for an espresso.

---
id: R000AC
title: Say in the evening that the water will be low at the next wake-up
kind: task
status: todo
parent: R000A6
labels: [station, design]
---

# R000AC: Say in the evening that the water will be low at the next wake-up

A machine that wakes by itself with little water has to be filled before the first drink, so early in the morning, or because somebody forgot at closing (@zach).

## Scope

- A third level beside Warn at and Block at. It counts only when a wake-up time is set.
- **On the way to sleep**, by hand or by itself: a popup says that the water will be low at the next wake-up. It has no time in it, and never delays the sleep.
- **While asleep**: one yellow line in place of the wake time, below the clock, large or small. With the clock off, it's there by itself.
- **On waking**, if it's still below that level: a popup says that it may have to be filled soon.
- It goes once the tank is filled.

## Out of scope

- Widgets (R00079). A warning isn't one: it can't be turned off or moved away, and shows only when there's something to do.

## Done when

- Against the mock, with little water and a wake-up time, both popups and the line show, and neither does with enough water or without a wake-up time.
- The machine sleeps at once, with the popup open.

## Notes

The pictures are still to be agreed on with @zach, and so is the level it starts with.

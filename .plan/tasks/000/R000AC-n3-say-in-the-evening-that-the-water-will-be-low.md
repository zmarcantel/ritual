---
id: R000AC
title: Say in the evening that the water will be low at the next wake-up
kind: task
status: done
parent: R000A6
labels: [station, design]
assignees: [zach]
started: 2026-12-30
finished: 2026-12-31
---

# R000AC: Say in the evening that the water will be low at the next wake-up

A machine that wakes by itself with little water has to be filled before the first drink, so early in the morning, or because somebody forgot at closing (@zach).

## Scope

- A third level beside Warn at and Block at. It counts only when a wake-up time is set.
- **10 minutes before the machine goes to sleep by itself**: a popup on the page says that the water will be low at the next wake-up. It has no time in it. Never over the screensaver (@zach). Closing it doesn't put off the sleep, so that tap isn't passed on to Decaid as somebody being there.
- **Put to sleep by hand**, it sleeps at once, without a popup.
- **While asleep**: one yellow line in place of the wake time, below the clock, large or small. With the clock off, it's there by itself.
- **On waking**, if it's still below that level: a popup says that it may have to be filled soon. @zach likes how that one looks.
- It goes once the tank is filled.

## Out of scope

- Widgets (R00079). A warning isn't one: it can't be turned off or moved away, and shows only when there's something to do.

## Done when

- Against the mock, with little water and a wake-up time, both popups and the line show, and none does with enough water or without a wake-up time.
- Closing the first popup leaves the time of the sleep as it was.

## Notes

The level it starts with is still to be agreed on with @zach.

Decaid doesn't say when it will put the machine to sleep. Only its answer to a heartbeat has the seconds left, and that starts the time over. Ritual can work it out, because its rules are known: the time in the settings, from the last touch in Ritual, the end of the last thing made, or waking up. While a wake-up keeps the machine on, it doesn't sleep. A touch in another skin at the same time isn't seen, and then the popup is early.

**Closing the popup must never put off the sleep** (@zach, 2026-12-30, a hard requirement). In Decaid's source, touches in a skin don't count by themselves. Only a heartbeat, a change to Decaid's settings, the machine coming back to idle, or a new connection starts the time over. So it's enough that Ritual sends no heartbeat for that tap. A test has to show that nothing at all is sent, and that the mock's machine sleeps at the same time as without the tap.

The popup also goes by itself once the sensor sees enough water. If somebody taps OK first and fills later, nothing more shows, and the line isn't there once the machine sleeps.

Not covered by that: a machine that's awake may say `needsWater` while the tank is out, or below Block at. When it goes back to idle, Decaid starts the time over by itself. Whether taking out the tank does that on a real machine isn't known. To be decided by @zach.

**Built** (2026-12-30), starting at 15mm. A test in the browser shows that nothing is sent for the tap on OK, and that the mock's machine sleeps when it would have, also after its tank was taken out. For that, Ritual puts it to sleep itself (@zach). With the screensaver off, only the two popups say it. Still to be seen on the real machine.

Without a clock, the line is at the bottom in the middle and no longer at the left (@zach), where it can stay when widgets come.

Called done by @zach, 2026-12-31.

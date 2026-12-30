---
id: R0007E
title: Patterns only where the tablet draws them easily
kind: task
status: in-progress
started: 2026-12-28
---

# R0007E: Patterns only where the tablet draws them easily

A pattern moves all night. Where the browser draws it without the graphics chip, that would keep the processor busy, warm the tablet and use its battery. So Ritual refuses there. Decided by @zach.

## Scope

- A short benchmark on the tablet itself. A browser doesn't say whether its canvas is accelerated, so what's measured decides.
- A strict limit, so that heat and battery are no concern wherever a pattern is offered.
- Where it fails, patterns can't be chosen, and the settings say why.

## Out of scope

- Drawing fewer frames, or a still pattern, on slow tablets.
- A list of tablets.

## Done when

- Against a slow and a fast benchmark that tests can set, patterns are refused and offered.
- It was tried on the iPad mini and on at least one inexpensive Android tablet.

## Notes

Measured 2026-12-27, for one frame: about 2ms on @zach's iPhone, and 1ms on a Mac. Without a graphics chip, 7 to 10ms on that fast Mac, and 44 to 59ms when it's slowed six times.

Open: the limit itself, when it's measured, and whether it's ever measured again.

**Built** (2026-12-28), with the suggested limit of 5ms for a frame. It is measured when the settings are opened or a pattern should be shown, kept on the tablet, and measured again when the browser is a newer one. Still to do: the iPad mini, and an inexpensive Android tablet.

**The first limit was wrong** (2026-12-28). @zach's iPad mini (A17) didn't get patterns. Now it draws for two seconds before it measures, and the limit is 20ms. The measurement read the same canvas several times, after which Chrome stops using the graphics chip. That a canvas isn't on the page makes no difference: Safari goes by its size, and Chrome by whether the whole page is hidden. A tablet that has none only says so in a small note at the end of the page. Still to do: the iPad's own number, and an inexpensive Android tablet.

Moved out of v0.6.0, to be done some time after it (@zach, 2026-12-30).

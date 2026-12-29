---
id: R0007D
title: The Breath pattern
kind: task
status: done
parent: R0007B
labels: [design]
started: 2026-12-28
finished: 2026-12-29
---

# R0007D: The Breath pattern

The last 40 shots as threads of one ribbon, sorted by how they differ. It opens and closes about every 21s, as one shot's pressure did.

## Scope

- Breath itself, on top of what Silk brings for every pattern.

## Done when

- It's drawn from real shots, also when they come from very different recipes.
- It keeps the same limits on brightness as Silk.

## Notes

The trial is `final-breath.js` in `build/patterns/lab`, which isn't in git. Its weak spots so far: it's plain while closed, and muddier with many recipes.

**The trial can leave out the newest shot:** it draws two of every three threads, whichever they are. The newest one always has to be there.

**The panel's suggestions** (2026-12-27, the same nine; not decided): fade the filled areas as they widen, since their hard edges look like cut paper (8 of 9); open and close more slowly (6); make the newest shot a little brighter (5); and keep it fuller while closed (5). To keep: that every thread is a real shot, and that they part where the shots differ.

**Still too fast** for @zach (2026-12-27), even in the trial `breath-3.js`, where a breath takes 32s and which has the panel's four changes and always shows the newest shot. To find the pace, the trial page has a slider for the speed, and begins at 40% for Breath.

**The pace is settled** (2026-12-27, @zach): 15% of what the trial had, which feels like as much movement as Silk. That's `breath-4.js`, where a breath takes about 3.5 minutes. Measured again: 3% bright on average, and 11.6% for the most lit places.

**Built** (2026-12-28), from the settled trial. Every line is the same as in the trial. With fewer than 28 shots, none is left out.

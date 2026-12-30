---
id: R00091
title: See the summary of earlier drinks
kind: task
status: done
parent: R00006
labels: [design]
assignees: [zach]
started: 2026-12-29
finished: 2026-12-29
---

# R00091: See the summary of earlier drinks

Somebody can look at the summary of a drink that they made before, for example to see its chart, or to rate it after all.

Tapping Drinks after a drink goes to Setup for the next one, so its summary is gone for good. Only the numbers of a coffee's shots are left, in the list on the Coffee tab.

## Scope

- A way to the summary of the last drink, and of earlier ones.
- What a summary shows of an earlier drink: its numbers, its chart, and its rating, which can be changed.

## Notes

- Decaid keeps each shot with its chart. It doesn't keep the milk or the water that went into the drink. Ritual would have to, as for totals over time (R0006F).
- Whether something that wasn't saved can still be saved from there is open. The coffee's values may have changed since.

**Important, and the last thing before 0.6 is released** (@zach, 2026-12-29). It needs a good bit of design, so the cleanup comes first.

**Approved by @zach** (2026-12-29), from pictures: a page in Drinks with every drink by day at the left, and the summary of the one that was tapped at the right. It opens from "Earlier drinks" on Setup, and from a shot in the Coffee tab's list, which then only shows that coffee.

- Stars, tastes and notes can be changed at any time, and are kept at once.
- **Make it again** opens Setup with that drink's coffee, grind, dose, yield, temperature and milk. What differs from what's saved is unsaved, as if somebody had just turned it. That answers whether something can still be saved from there.
- Ritual notes the drink, its milk and its water with each shot from now on. Older shots, and those of other skins, only have their coffee's name.
- Hot chocolate and tea aren't listed, because there's no shot to note them with.

**Built** (2026-12-29), and checked with a shot in a real Decaid: its chart, its stars and the note of its drink. What it does is in the guide, under the summary.

## Done when

It's designed and approved, and the summary of any earlier shot can be opened.

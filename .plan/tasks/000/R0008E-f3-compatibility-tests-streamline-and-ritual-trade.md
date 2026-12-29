---
id: R0008E
title: "Compatibility tests: Streamline and Ritual trade recipes on one Decaid"
kind: task
status: todo
parent: R00005
---

# R0008E: Compatibility tests: Streamline and Ritual trade recipes on one Decaid

Streamline and Ritual run on the same real Decaid, with DYE2, and trade recipes back and forth (@zach's idea, 2026-12-28). What sharing recipes is built on comes from reading their code, and nobody has tried it yet.

The Decaid that the tests already run has both Streamline and DYE2 in it. The tests use both skins as a person would, by tapping.

## Scope

**A trial first**, before any code for recipes, to see whether what was read is true: a recipe that's saved in Streamline, as DYE2 keeps it, and one that's written the way Ritual would, as Streamline shows it and brews it.

Then, along with the feature:

- **Streamline to Ritual**: saved there, imported here, and the machine gets the same values.
- **Ritual to Streamline**: the same the other way. Then it's changed there, and Ritual notices.
- **Back and forth**, several rounds: no number drifts from rounding, and neither loses what only the other knows, such as the milk's grams.
- **Both change the same recipe**, with each answer: use one, use the other, keep both, not now.
- **Trouble**: the recipe is removed or copied in Streamline, or DYE2 is off.

## Done when

- All of these pass on the pinned Decaid.
- They also ran against the DYE2 on @zach's tablet, 0.1.55, if that version can be had. The pinned Decaid has 0.1.48.

## Notes

- Streamline's screens aren't ours, so an update can break these without anything being wrong in Ritual. The pinned Decaid pins Streamline too, so that only happens when moving to a newer one, which is when it's good to know.
- It's part of the slow tests on a real Decaid, not of every push.

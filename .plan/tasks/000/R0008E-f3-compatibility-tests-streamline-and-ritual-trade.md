---
id: R0008E
title: "Compatibility tests: Streamline and Ritual trade recipes on one Decaid"
kind: task
status: done
parent: R00005
assignees: [zach]
requires:
  - R0008F
started: 2026-12-28
finished: 2026-12-30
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

- The suite without a browser runs in CI on every push.
- The one with Streamline runs in CI every night.
- All of these pass on the pinned Decaid.
- They also ran against the DYE2 on @zach's tablet, 0.1.55, if that version can be had. The pinned Decaid has 0.1.48.

## Notes

- Streamline's screens aren't ours, so an update can break these without anything being wrong in Ritual. The pinned Decaid pins Streamline too, so that only happens when moving to a newer one, which is when it's good to know.
- **Two suites** (@zach, 2026-12-29). What needs no browser runs on every push, and is a task of its own: Ritual's recipe code against a real Decaid, with recipes that Streamline saved. What needs Streamline's screens runs every night, with the newest Streamline and DYE2. A failure on a push is then ours, and one at night is most likely a change of theirs.

**The trial** (2026-12-28), with Streamline 0.2.54 and DYE2 0.1.55. What was read in their code is true:

- A recipe that's written the way Ritual would shows in Streamline, and the machine gets its values. When it's changed and saved there, the part that only Ritual knows stays.
- Applied and saved three times, no number changes: 18.3g, 37.5g, a grind of 2.35, 0.75ml/s. A changed brew temperature comes along.
- Streamline gets the dose, yield and grind from the recipe's `workflow`, and the steam from its `dashboardVariables`. Ritual has to write both.
- Streamline writes a grind as "2.70" to the workflow, and DYE2 keeps "2.7", so grinds are compared as numbers if they are some.
- A grind that isn't a number, such as "2+3 clicks", stays when it's used and saved in Streamline. DYE2's own editor can't show it, and loses it when the recipe is saved there. A grind that's gone isn't a change to take over.
- DYE2's editor can't copy a recipe with Ritual's part. "Read From" only reads the workflow or a favorite.
- The `changed` channel says nothing when a recipe is written or removed. Ritual has to read the recipes again when it needs them.
- With DYE2 off, its recipes can still be read and written.
- Decaid updates DYE2 and Streamline by itself. The pinned one comes with 0.1.48 and 0.2.43, so the tests should say which versions they ran with.

Built on 2026-12-29: `test/real/streamline.spec.ts` taps in Streamline 0.2.54, in the pinned Decaid, as part of the nightly `npm run real`. It passed 10 times out of 10 on a Mac. On GitHub it hasn't run yet.

Streamline does nothing when somebody taps the recipe that's already highlighted, so that it never undoes a change. If Ritual changes that recipe meanwhile, somebody has to choose another one there first. That's how Streamline wants it, and isn't a mistake in the recipe.

**Seen on GitHub** (2026-12-30): both suites pass, on every push. The one with Streamline is part of "Real Decaid", which also runs every night on `main`, with the newest Streamline and DYE2. On a Mac it passed with DYE2 0.1.55.

## Links

- Requires: [R0008F: Recipe tests on a real Decaid run in CI on every push](R0008F-h2-recipe-tests-on-a-real-decaid-run-in-ci-on.md)

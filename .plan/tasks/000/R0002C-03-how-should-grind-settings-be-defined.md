---
id: R0002C
title: How should grind settings be defined?
kind: decision
status: todo
parent: R00003
labels: [station]
---

# R0002C: How should grind settings be defined?

How Ritual represents and helps set grind settings, for connected smart grinders and for manual grinders
recorded by hand. To be designed with @zach.

## Options

To be explored as v0.3.0 starts. What @zach wants a grinder's record to have, and what Decaid's own record has for it:

| What | In Decaid's record |
| --- | --- |
| Brand and model | Only `model`. Ritual already reads a brand of its own from `extras` |
| A name that its owner gives it, such as "Kitchen grinder" | Nothing |
| Burr set, or several of them | One: `burrs` (its name), `burrSize` and `burrType` |
| Whether steps are whole or fractional | Not as such: `settingType` (`numeric` or `preset`), `settingValues`, `settingSmallStep` and `settingBigStep` |
| Kind of catch cup | Nothing |

What Decaid has nothing for can go in the record's `extras`, under `ritual`, as the brand does. Other skins won't show it.

Questions to settle:

- Is the name optional, with brand and model shown when there's none?
- With several burr sets, is each its own record, or does one record have a list and say which is in? A grind setting only means
  something for the burrs it was used with.
- What is the catch cup for: only a note, or does it change a step, such as whether to move the coffee to the portafilter?

How it's stored, agreed with @zach:

- Ritual's whole grinder is an object of its own in `extras.ritual`, with a version number. It's the source of truth.
- `toDecaid` makes Decaid's fields from it, for other skins: the brand and model joined with a space, the burrs, the steps and so on.
  Both are always saved together, so nothing has to be parsed. This replaces the brand that Ritual now takes off the front of `model`.
- If `toDecaid` of ours no longer gives what's in Decaid's fields, something else changed the record. That's rare: Decaid 0.9.5
  has no screen for it, so it takes another skin or program. Ritual doesn't pick a side. It says which fields differ, and
  brings the person to the screen for updating a grinder (R00035) to settle it.

Still open: what Ritual shows and uses until that's settled. It shouldn't hold up making a coffee.

## Recommendation

None yet.

## Outcome

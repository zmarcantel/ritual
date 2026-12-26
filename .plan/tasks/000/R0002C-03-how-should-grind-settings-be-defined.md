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

## Recommendation

None yet.

## Outcome

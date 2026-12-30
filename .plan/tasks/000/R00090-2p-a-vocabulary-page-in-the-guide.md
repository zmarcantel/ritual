---
id: R00090
title: A vocabulary page in the guide
kind: task
status: todo
labels: [design]
---

# R00090: A vocabulary page in the guide

One page in the developer guide says what each of Ritual's own words means, and the app uses each word for that and nothing else (@zach's idea, 2026-12-29). "Save as a recipe" made it clear that this is needed: nobody could tell whether a recipe belongs to one coffee, replaces the drink, or is a style.

## Scope

**A drink fits any coffee, and a coffee only overrides values in it.** Nothing in Ritual is a drink that's tied to one coffee. The page starts with that, because the other words follow from it.

| Word | What it is | Tied to a coffee? | Example |
| --- | --- | --- | --- |
| Drink | What somebody makes: how much milk or water, and how hot | No | Flat White, or a Flatter White of somebody's own |
| Style | A small change that goes on any drink | No | Extra Hot: milk +5° |
| Coffee | The beans, and how they're brewed: dose, grind, yield, temperature, profile | It is the coffee | Huila: 17.9g at 2.3 |
| This coffee in this drink | What a coffee overrides in one drink only | Yes, as an override | Huila as a lungo |

- **Not "recipe".** It's DYE2's and Streamline's word for a drink with a coffee, so Ritual only says it when it talks about those. "Start with the recipe of", in the form of a coffee, gets other words.
- Also: dose, yield, ratio, grind, profile, bag, milk in the drink, what's left over, saved and unsaved.
- For each word: what it isn't, if people mix it up, and what it's called in the code if that differs.

## Out of scope

- Renaming what the code calls a recipe, unless the page shows that it's confusing there too.

## Done when

- The page is in the guide, and the page about words and numbers links to it.
- Every word on Ritual's screens was checked against it.

## Notes

Moved out of v0.6.0, to be done some time after it (@zach, 2026-12-30).

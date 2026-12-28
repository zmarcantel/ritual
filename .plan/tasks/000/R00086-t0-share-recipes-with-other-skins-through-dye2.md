---
id: R00086
title: Share recipes with other skins through DYE2
kind: task
status: todo
parent: R00005
---

# R00086: Share recipes with other skins through DYE2

Whoever comes from another skin finds their drinks in Ritual, and can take what they made in Ritual back with them. DYE2 is where skins share recipes, so Ritual must not lock anybody in (@zach, 2026-12-28).

Coffees, bags, grinders and shots are Decaid's own records, and shared already. Recipes are what's missing.

## Scope

- Ritual shows the recipes that DYE2 has, and can make them.
- What's saved in Ritual is in DYE2 too, so that other skins and DYE2 have it.
- Without DYE2, or while it's off, Ritual keeps working by itself.

## Notes

From DYE2's code, 0.1.48, which comes with Decaid 0.9.5:

- A recipe is a whole drink: a name, the kind of drink, who it's for, the coffee and bag, the profile, the dose, yield, grind, grinder and temperature, and the settings for steam, hot water and flush.
- They're one list, under `recipes` in the store of `dye2.reaplugin`. DYE2 reads it again just before it writes, and changes only the fields that differ. Ritual can do the same. Two apps that write in the same moment can still lose a change, which DYE2 accepts.
- DYE2 keeps the fields that it doesn't know when it changes a recipe. So what only Ritual has, such as the milk's weight and temperature, can go in a part of its own.
- `save-recipe` saves what the machine is set to as a new recipe, `selection` says which one is chosen, and the `changed` channel says when something changed.

To be drawn first, together with styles: a coffee can have several of these recipes, and Ritual keeps one for each coffee.

## Done when

- A recipe that's made in DYE2 can be made in Ritual, and one that's saved in Ritual shows in DYE2 with the same values, on a real Decaid.
- Changing a recipe in one keeps what only the other knows.

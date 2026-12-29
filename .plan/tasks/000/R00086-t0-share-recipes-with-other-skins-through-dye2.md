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

- **Only drinks that somebody saved on purpose are shared.** Every coffee with every drink would flood the other skin.
- **Import.** Ritual lists the recipes that it didn't make, and somebody picks. It asks only for what's missing: which drink, which milk, and how much. The same recipe then gets Ritual's part, so there's no second one. Until then Ritual never changes it.
- **Ritual's part** of a recipe holds a version, the recipe's id, the drink, the milk and its grams, the style, and a hash. Ritual keeps a copy of the whole recipe in its own storage, for when DYE2 is off or the recipe is removed there.
- **The hash** covers only what makes the drink: coffee, grinder, profile, dose, yield, grind, temperature, steam and water. Numbers are rounded first. Which button the recipe is on, or when it was edited, doesn't count.
- **An id that isn't the recipe's own** means that it's a copy of one of Ritual's, and so a new recipe.

### When it was changed in another app

The hash differs. Ritual says what changed, from its own copy, and asks. Every answer leaves one recipe that's the same in both, or two separate ones (@zach, 2026-12-28):

- **Use the changes**: Ritual takes them over.
- **Keep mine**: DYE2's goes back to Ritual's. The sheet says that this changes it in the other app too.
- **Keep both**: two recipes, in both. The second has the same drink and milk, and another name.
- **Not now**: Ritual uses its own, doesn't write to DYE2's, and asks again the next time that the recipe is opened. Never in the middle of a drink.

There's no "always ignore", because the two would stay different without anybody noticing.

If only Ritual's changed, it's written to DYE2 without a question. If a recipe is gone from DYE2, Ritual asks whether to keep it.

A changed steam time keeps the grams, and becomes that drink's own time.

## Notes

From DYE2's code, 0.1.48, which comes with Decaid 0.9.5:

- A recipe is a whole drink: a name, the kind of drink, who it's for, the coffee and bag, the profile, the dose, yield, grind, grinder and temperature, and the settings for steam, hot water and flush.
- They're one list, under `recipes` in the store of `dye2.reaplugin`. DYE2 reads it again just before it writes, and changes only the fields that differ. Ritual can do the same. Two apps that write in the same moment can still lose a change, which DYE2 accepts.
- DYE2 keeps the fields that it doesn't know when it changes a recipe. So what only Ritual has, such as the milk's weight and temperature, can go in a part of its own.
- `save-recipe` saves what the machine is set to as a new recipe, `selection` says which one is chosen, and the `changed` channel says when something changed.

To be drawn first, together with styles: a coffee can have several of these recipes, and Ritual keeps one for each coffee.

From the code of Streamline 0.2.54, its default skin, and not tried yet:

- Dose, yield, grind, grinder, coffee and profile are the same values. The brew temperature is too: both set the first step, and move the others by as much.
- "Save as a recipe" can store the steam settings for a plain espresso too, so they don't say whether a drink has milk. The kind of drink is optional text.
- Streamline's recipe buttons are off until somebody turns them on, so many people have no recipes to bring.
- The grind belongs to the coffee and grinder in Ritual, and to each recipe in DYE2. A change in Ritual goes to all the recipes that it manages for that coffee.

## Done when

- A recipe that's made in DYE2 can be made in Ritual, and one that's saved in Ritual shows in DYE2 with the same values, on a real Decaid.
- Changing a recipe in one keeps what only the other knows.

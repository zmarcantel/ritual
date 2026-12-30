---
id: R00086
title: Share recipes with other skins through DYE2
kind: task
status: done
parent: R00005
requires:
  - R0008E
started: 2026-12-29
finished: 2026-12-30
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

**The design** (2026-12-28, @zach), after three UX reviews and four of the baristas:

- **A strip on Setup, always the same**: "Another app changed this recipe" and "See changes". Whoever ignores it brews with Ritual's values.
- **"See changes" opens a comparison**: a column for "Ritual" and one for "Other app", with only what differs, and a button under each: "Use 29" and "Use 27", or "Use Ritual's" and "Use the other app's". Below both: "Both apps will have the same." Then "Keep both" and "Not now". Never "yours" or "mine", because the same person often made both changes. One side is chosen as a whole.
- **It's one component**, and the question about a grinder that another app changed uses it too, without "Keep both".
- **The title is the recipe's own name**, such as "Morning Flat White".
- **"Keep both" says which one is renamed**: "“Morning Flat White 2” gets 27".
- **Import**: nothing is ticked, the last used come first, with that date, and each shows its grind. Then one page for each, with "1 of 2" on it.
- **Milk**: the first recipe starts with none chosen, and the next with the one that was just picked. The grams start at the drink's usual amount, and say so. The label is "Milk in the cup".
- **An espresso needs one tap**: no milk, and the drink is already chosen if it's in the name.
- **"You can also do this later, in the settings."**
- **Saved drinks** are at the top of the drink menu.

Left out: naming the other app, because a recipe doesn't say which one changed it; when each side changed, because DYE2 doesn't always keep that; "Select all"; and "Not sure" for the milk.

Along with it, for all of Ritual:

- The Milk step on Setup shows the grams too: "130g, 30s".
- A strip doesn't move the dials below it, also the one that asks for a rating.

Seen in the trial (R0008E): when another app changes the coffee, the coffee's id that Ritual left in the workflow stays. A shot from then on has the new coffee's name and the old one's id, and Ritual leaves it out of that coffee's shots. The same goes for the burrs.

That's fixed (@zach, 2026-12-29): the note says beside which name it was written, and only counts as long as that's still there. Shots that were filed wrong before that stay so.

Built so far (2026-12-29): reading and writing the shared recipes, with the hash, in `shared-recipes.ts`, which no screen uses yet. The comparison, for now for a grinder. The Milk step says "130g, 30s", and a strip on Setup doesn't move the dials. Next is importing, which makes a saved drink, so that has to be drawn first.

**Saved drinks are gone** (@zach, 2026-12-29), so what's said above about sharing and importing those has to change. DYE2's recipe is only a format to translate to. Proposed, and not decided: one recipe for each favorite drink, always with the coffee that's in use, and what's changed there becomes that coffee's override in that drink.

**One recipe for each favorite drink, always with the coffee that's in use** (@zach, 2026-12-29). That's built, and so is the question when another app changes one: the strip on Setup, and the comparison. It's in the design guide, on a page of its own. "Keep both" isn't there, because there are no saved drinks to be the second one.

A value from the other app goes to where Ritual keeps it, as when it's saved on the summary. So a grind that was changed for a Flat White goes to the coffee, and counts for its espresso too. Only a drink with its own shot, such as a lungo, has it for itself. That isn't confirmed yet: the proposal said that it becomes that coffee's override in that drink.

What's left is importing: recipes that Ritual didn't make. Its drawing has to change first, because a recipe becomes a coffee in a drink, and not a saved drink.

**Importing is built** (2026-12-29), as in the drawing that @zach approved. Setup asks once, and the settings have it under Brewing. Steam and water stay out, because in Ritual they belong to the drink with any coffee. What is left is R0008E, which waits for a run on GitHub.

## Done when

- A recipe that's made in DYE2 can be made in Ritual, and one that's saved in Ritual shows in DYE2 with the same values, on a real Decaid.
- Changing a recipe in one keeps what only the other knows.

## Links

- Requires: [R0008E: Compatibility tests: Streamline and Ritual trade recipes on one Decaid](R0008E-f3-compatibility-tests-streamline-and-ritual-trade.md)

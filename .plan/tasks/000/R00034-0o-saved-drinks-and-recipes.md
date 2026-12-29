---
id: R00034
title: Saved drinks and recipes
kind: task
status: done
parent: R00005
assignees: [zach]
requires:
  - R00089
started: 2026-12-28
finished: 2026-12-29
---

# R00034: Saved drinks and recipes

Save and repeat drinks.

## Notes

Questions before this can be designed. Each coffee already keeps a recipe, and each drink its own milk and water:

- What does a saved drink add? Perhaps a name for the whole of it, such as "Morning Flat White": the drink, its coffee, milk, pitcher and mug.
- Where are they chosen: among the drinks at the top, or on a page of their own?
- Can one coffee have several recipes, such as an 18g espresso and a 20g one for milk? Today the last saved one counts for every drink.
- If its coffee is finished, does a saved drink wait for a new bag, or take the coffee that's in use?

**Answered: a saved drink has its own recipe.** It's usually the same as the coffee's, but it may not be. For example, somebody else in the house prefers a longer shot, for more bitterness, and warmer milk in the same Latte. So it needs its own yield, milk temperature and so on, not only a name. DYE2's recipes are close to this: see Open questions in the design guide.

**@zach: a style, and not a person** (2026-12-28). What the design guide calls a person becomes a preset that anybody can use, such as "Extra Hot" or "Light Milk". On Setup its button is below the drink and above the coffee, and doesn't say who it's for. Somebody's own way of having a Latte is then a style too, with any name. The guide still has people, and changes when this is designed.

**The order of the layers is settled** (2026-12-28): the profile at the bottom, then the coffee, then the style over both. A drink's own shot is between the coffee and the style. It's in the guide, on the page about drinks.

**What a style can change** (2026-12-28, @zach). Each value is either set, or changed by some amount, and never both. "Extra Hot" is 5° hotter than usual for any milk: 65° for all of them would be 5° more for whole milk, and 12° more for almond. "Water at 85°" is exactly that, whatever the drink usually has. In Rust's words, and a discriminated union in TypeScript:

```rust
enum Tweak<T> {
    To(T),      // exactly this: 85°
    By(Change), // compared with what it would have been: +5°
}

struct Style {                          // None = as usual
    name: String,
    milk_temperature:  Option<Tweak<Degrees>>,
    water_temperature: Option<Tweak<Degrees>>,
    brew_temperature:  Option<Tweak<Degrees>>,
    milk:  Option<Tweak<Grams>>,        // By is a percentage
    water: Option<Tweak<Milliliters>>,  // By is a percentage
    dose:  Option<Tweak<Grams>>,        // By is in grams
    ratio: Option<Ratio>,               // only ever set
}
```

- Milk and water change by a percentage, because 20g less is half of a Cortado's milk, and a ninth of a Latte's. "Light Milk" at −25% fits both.
- The ratio is only ever set. It already follows the dose, and "1:2.5" is how people say it.
- The result stays within Ritual's limits, so that +5° never takes milk past 70°.
- DYE2 gets the final number, because it has no field for a difference. The style itself is in Ritual's part of the recipe.
- On screen, "Set" starts on what fits most often. Milk and brew temperature, and the amounts of milk and water, start on "Change by". Water temperature and dose start on "Set to".
- The list says which it is: "Extra Hot: milk +5°", "Cooler Water: water at 85°".

**"+ New style" on the summary** (2026-12-28, @zach): with no style on, the changes that are checked under "Unsaved" can become a new style, if a style can hold them. The form opens filled in, so only a name is missing. Milk is an amount in percent ("Milk −19%"), a milk temperature is an amount too, and the rest is set.

**With a style on**, a value that it touches is saved back to it.

**Styles are built** (2026-12-29), as described above. The design guide has them on the page about drinks, and saving with one on is on the page about saving. The button on Setup is always there, and says "As Usual" with none on. The form got a cross that isn't in the drawing, to make a value as usual again. What's left here is a saved drink: the drawing of "Save this drink" on the summary comes first. DYE2 gets a style's final numbers together with sharing recipes.

**There are no saved drinks** (@zach, 2026-12-29). A drink fits any coffee, and a coffee only overrides values in it. A drink that's saved together with one coffee is the inversion of that, so "Save this drink", "Save as a recipe" and a "Saved" row in the drink menu aren't built. This replaces what's said above about saved drinks.

What comes instead is **"+ New drink"**, beside "+ New style" on the summary's Unsaved tab. It makes a drink of somebody's own, such as a Flatter White. It's only there if something of the drink itself changed: milk, water, chocolate, or the ratio of a drink with its own shot. Grind and dose go to the coffee.

- "+ New drink" on the summary makes a drink of what was changed, if any of that belongs to the drink (@zach, 2026-12-29).

## Links

- Requires: [R00089: Nothing is saved until somebody says so](R00089-4x-nothing-is-saved-until-somebody-says-so.md)

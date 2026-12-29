---
id: R00089
title: Nothing is saved until somebody says so
kind: task
status: done
parent: R00005
assignees: [zach]
started: 2026-12-28
finished: 2026-12-28
---

# R00089: Nothing is saved until somebody says so

Turning the milk to 105g changes a Flat White for good, and nothing says so. The grind and the dose only change for this drink, until somebody saves them. It should be one rule: nothing that's changed while making a drink is saved until somebody says so (@zach, 2026-12-28).

Styles are built on it. With one on, a change can belong to the coffee, the drink, the milk or the style.

## The feature

**Every value knows where it came from.** A drink's values come from layers that cover each other: the coffee, the drink, the milk and the style. What's used has exactly one source, and a change is saved back to that source. So nobody has to choose a place (@zach's idea).

```rust
enum Source { Coffee, Drink, Milk, Style }
struct Sourced<T> { value: T, source: Source }
```

If a style changes a value by an amount, the style had the last word, so it's the source.

**On the summary**, the box with the numbers has two tabs when something isn't saved: "Summary" and "Unsaved 3". Unsaved opens first. Without changes there are no tabs, and the box is as it was.

- Each change is a row: "Milk", "130g → 105g", and "Flat White" under "Save to".
- **One change** has no checkbox, only "Save to Huila".
- **Several** have a checkbox each, and one "Save". Nothing is checked at first, and the whole row can be tapped. Without a check, Save is dimmed.
- **After saving**, the row has a green ✓ and the number in the tab goes down. "Undo" takes back the last save, until the page is left. It's beside Save, so that a double tap can't undo.
- Nothing is highlighted, because that would be advice.
- A style shows what it becomes: "Extra Hot, now +8°".
- A milk is "Whole Milk" there. "Whole" alone reads as "the whole drink".
- Only what somebody changed is listed. If the yield follows the dose, only the dose is.
- With four or more, the list scrolls and the buttons stay.

It replaces "Save as my recipe" in the review. What changed is a fact about the drink, and not an opinion of it, so it doesn't depend on the stars.

**On the Steam and Hot Water tabs**, which have no summary, a "Save" appears once a dial is turned.

## Out of scope

- The settings screens. What's changed there is always saved right away, because that's what somebody came for.
- What was picked last, such as the drink, the coffee and the milk. Ritual remembers that for itself, and it changes no recipe.
- Choosing another place for a change. That's done in the form of the drink, the style or the milk.
- "+ New style", which comes with the styles.

## Done when

- No dial changes a drink, a milk, a tea or the steam's settings by itself.
- Every value that was changed can be saved to where it came from.
- The guide says what is saved when, and why.

## Notes

Three designers and four baristas (all played by agents) looked at it. Everybody wanted the boxes empty, or a one-off would be saved out of habit. Rejected: a button for each layer (which takes what, and the order matters), a button for each place in each row (it makes people think), "Save all", and columns of checkboxes.

Where the source can surprise somebody: a change with a style on changes that style for every drink, and a yield usually belongs to the coffee and so to every drink with it. The row says so, and leaving it unchecked is always fine.

**What isn't saved, and the next drink** (@zach):

- The grind, the dose, the yield and the brew temperature stay for the next drink with the same coffee and the same drink, so that somebody can dial in over a few shots and save once. They go back to what's saved after a break, or with another coffee or drink.
- Milk, water and steam go back for every new drink.
- "Reset" goes back to what's saved, and not to what this drink began with.

**A yellow dot marks what isn't saved** (@zach), after the name of the dial, "Grind ●", and before the line that explains it, "● Grind changed from 2.4". The two always come together. The number and the words keep the text color, and the dot never blinks. It's 10px, in the yellow of a warning, because somebody else at the machine may use a value that they don't expect. In the light theme it has a thin outline in the dark yellow, or it's too weak. The summary's rows have none, because the tab says "Unsaved". For a screen reader the dial says "not saved".

Rejected: the number in pink (looks wrong), in green (means on target and saved) or in gold (means coffee), and a dot in the text color (easy to miss).

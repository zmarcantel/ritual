---
id: R000A2
title: Every unit can be chosen, on a page of its own
kind: task
status: done
parent: R00006
labels: [design]
started: 2026-12-29
finished: 2026-12-29
---

# R000A2: Every unit can be chosen, on a page of its own

@zach (2026-12-29): people use a mix, such as grams, Celsius and ml/s for coffee, but oz for mugs and milk. So there's a units page in the settings, with a choice for essentially every kind of thing that Ritual shows, and not one switch for all.

## Scope

- What there is to choose for: coffee, milk, water and mugs, temperatures, flow, pressure, the tank's level.
- The choices that are in the settings already move there, such as the sizes of mugs in oz or ml.
- It touches every page that shows a unit, so its design comes late in this release.

## Done when

- Each can be chosen, and every page, dial and chart shows it.
- What's saved and sent to Decaid stays as it is.

## Notes

2026-12-29: six choices, on the page Units: coffee, milk, water and mugs, temperature, pressure, and the water tank. At first everything is as it was before, so grams, Celsius, bar and millimeters, and fluid ounces for water. Flow has no choice, because nobody uses anything but ml/s.

Everything in Ritual is still counted as Decaid does, and only `units.ts` converts, where something is drawn. What somebody sets in another unit becomes the roundest metric number that looks the same. Bags are typed in the unit of coffee.

The chart's lines stay where they are, so in psi they're at 44, 87 and 131.

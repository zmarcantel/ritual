---
id: R000B4
title: Search the coffee lists
kind: task
status: todo
parent: R000B3
labels: [design]
---

# R000B4: Search the coffee lists

The Coffee tab, and wherever somebody chooses a coffee: for a drink, for a recipe, and in the earlier drinks. By name, roaster, country, process and what's in the notes.

## Notes

The list on the page gets shorter while somebody types, as in the search for a profile. A floating list would cover it. `isFound` in `src/drink/similar.ts` does the finding. Notes are free text, so they're searched as such, and not as a list of flavors.

## Done when

A coffee can be found by any of these in every list of coffees, and the guide says how.

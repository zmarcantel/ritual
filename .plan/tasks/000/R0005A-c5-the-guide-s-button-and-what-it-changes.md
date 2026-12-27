---
id: R0005A
title: The guide's ? button, and what it changes
kind: task
status: todo
parent: R00059
labels: [design]
requires:
  - R0002D
---

# R0005A: The guide's ? button, and what it changes

The **?** beside the light and dark button turns the guide on for one drink. While it's on, it's green, and another tap turns it off.

## Scope

- One shared component for the sentence, white, and at the same place on every page. Rings shrink to make room: 190 to 154, and the steam timer 370 to 330.
- It ends by itself with the drink, a tea too.
- Nothing that a guest changes is kept, except the coffee used from the bag. Steam times don't learn, and the shot isn't in the coffee's list.
- The next drink has the owner's settings, and says so if the grinder has to be turned back.

## The text

- For a screen reader: "Guide me through this drink"

## Done when

- A drink that's made with the guide on leaves everything as it was, but for the bag.
- On a page that has no text yet, nothing moves.

## Links

- Requires: [R0002D: Guided flow](R0002D-z6-guided-flow.md)
- guide/src/routes/design/guided.mdx

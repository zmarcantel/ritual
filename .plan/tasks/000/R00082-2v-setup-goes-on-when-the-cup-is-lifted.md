---
id: R00082
title: Setup goes on when the cup is lifted
kind: task
status: done
labels: [design]
started: 2026-12-28
finished: 2026-12-29
---

# R00082: Setup goes on when the cup is lifted

Milk already opens its timer when the pitcher is lifted. @zach asked for the same on Setup: when the cup with the beans is lifted and the scale goes below 0, Brew opens.

## Scope

- When the lift counts, and when it doesn't.
- What Setup's grind has to say after that, because it's needed while grinding.

## Done when

- With the dose weighed, lifting the cup opens Brew without a tap.
- An empty cup that's lifted, or beans that are still being corrected, don't.
- The guide says so.

## Notes

Not designed yet.

**What the scale does on Setup** is less clear than with milk: the cup goes to the grinder with the beans, and may come back with the grounds. The grind is only on Setup as something to set, although Brew also says it, as in "17.9g at 2.4". Brew already shows the dose until something was weighed there, so grounds can be weighed after the page has changed.

**Built** (2026-12-28): Brew opens once about the dose was still for a second and the cup was then gone for a second. It doesn't for an empty cup, for beans that are taken out again, or while a menu is open. Going back to Setup, it stays there until beans are weighed again. Brew says the dose and grind in large numbers, and "Set the grinder to…" comes along. Hot chocolate still waits for the tap.

---
id: R000BD
title: Zero the scale by itself when it's safe
kind: task
status: todo
parent: R000B3
labels: [design]
---

# R000BD: Zero the scale by itself when it's safe

When the finished shot is lifted off, the scale still counts from the empty cup, so it reads about −290g. An empty pitcher of 312g then shows as 22g, unless somebody taps **Zero** first. Ritual knows enough to do that by itself (@zach, 2027-01-01).

## Scope

- After a shot, with Milk open: zero the scale once the cup is gone.
- Go through every other moment when something is lifted off or put on, and zero there too where it's safe and saves a tap. Candidates are the bowl of beans after weighing them, the pitcher after its milk is in the cup, and the mug after hot water.
- Say on the screen what happened, if it isn't obvious.

## Out of scope

- A Zero on Setup for a scale that's built in. That's [Zero the built-in scale on Setup](R000A4-x5-zero-the-built-in-scale-on-setup.md).

## Done when

- After a shot, an empty pitcher shows its own weight without a tap on Zero.
- Each other moment is either done, or has a reason here why it isn't safe.

## Notes

What makes it safe is a weight below 0 that stays still: then there's less on the scale than when it was last zeroed. What to watch out for:

- **A weight that's still moving.** A cup that's half lifted, or a scale that's being carried, isn't an empty scale.
- **A cup that comes back**, such as one that was only lifted to look. Zeroed without it, its whole weight would count.
- **During a shot**, Decaid doesn't let a skin zero the scale. When a shot starts, Decaid zeroes it itself, so Brew needs nothing.
- **While the pitcher is being steamed.** From what was on the scale, Ritual tells whether a tap on Espresso was meant, and a zeroed pitcher counts there. Zeroing in between must not change that.

[Know pitchers and mugs by their weight](R000BF-v4-know-pitchers-and-mugs-by-their-weight.md) goes further: a saved pitcher is zeroed without a question.

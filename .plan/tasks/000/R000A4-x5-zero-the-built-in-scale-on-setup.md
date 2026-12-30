---
id: R000A4
title: Zero the built-in scale on Setup
kind: task
status: todo
parent: R00087
labels: [design]
---

# R000A4: Zero the built-in scale on Setup

Setup has no Zero button, because the scale in front of people has its own (@zach, 2026-12-30). Brew has none either, because a shot zeroes the scale by itself when it starts.

A Bengle's scale is built into the machine. If it has no button of its own, nobody can zero it with the cup on it, and the dose can't be weighed.

## Scope

- Find out whether a Bengle has a way of its own to zero its scale.
- If not, a way to do it on Setup, only with a built-in scale.
- Whether Brew needs one too.

## Done when

- On a Bengle, the beans can be weighed in a cup without going to another page.

## Notes

Decaid can zero a built-in scale: `tareIntegratedScale` in its Bengle code. Milk keeps its Zero for every scale.

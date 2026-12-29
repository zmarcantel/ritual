---
id: R0008A
title: Every value knows where it came from, and dials change only this drink
kind: task
status: done
parent: R00089
assignees: [zach]
started: 2026-12-28
finished: 2026-12-28
---

# R0008A: Every value knows where it came from, and dials change only this drink

The base for the rest: each value of a drink has its source (coffee, drink, milk or style), and what's changed is kept beside it and not in it.

## Scope

These save themselves today, and count only for this drink from now on:

- **Setup**: the milk and the chocolate.
- **Milk step**: the milk in the drink, the steam's time, temperature and flow, and the pitcher's minimum.
- **Water step**: the amount, the temperature and the flow.

## Done when

- A type says which sources there are, and a value without one doesn't compile.
- There's one list of what changed, each with its old and new value and its source, for the summary to show.
- There's one way to save a change, and one to take that back.

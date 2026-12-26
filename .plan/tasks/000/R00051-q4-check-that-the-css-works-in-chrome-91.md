---
id: R00051
title: Check that the CSS works in Chrome 91
kind: task
status: todo
parent: R00002
labels: [design, testing]
---

# R00051: Check that the CSS works in Chrome 91

A check that fails when a style uses something that Chrome 91 doesn't have. The compiler does this for JavaScript already, but
nothing does it for CSS, and an old WebView skips what it doesn't know without a word.

Known to be too new: `color-mix()`, `:has()`, container queries and nesting. The prototypes of the look use `color-mix()`, so that
has to become plain colours (R00027).

## Done when

- `npm run check` fails for each of those four, and names the file and the line.

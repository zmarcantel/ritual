---
id: R00051
title: Check that the CSS works in Chrome 91
kind: task
status: done
parent: R00002
labels: [design, testing]
finished: 2026-12-26
---

# R00051: Check that the CSS works in Chrome 91

A check that fails when a style wouldn't work in Chrome 91. The compiler does this for JavaScript already, but nothing does it for CSS, and an old
WebView skips what it doesn't know without a word.

Developers write modern, clean CSS. The build translates what it can, tests prove that it did, and the check refuses the rest (@zach). There are no
polyfills. What a page can do without goes in `@supports`.

## Done when

- `npm run lint` fails for `:has()`, container queries and anything else that isn't translated, and names the file and the line. What's translated,
  such as nesting and `oklch()`, and what's in `@supports`, is fine.
- The build fails if anything too new is left in the CSS that it made, such as `color-mix()` with a variable in it.
- The end-to-end tests also run in a browser that old, and show that each thing that's translated works there.
- The guide says how to write CSS.

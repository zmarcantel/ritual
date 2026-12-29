---
id: R0009B
title: Find a starting point for a coffee and a grinder
kind: task
status: todo
labels: [design]
---

# R0009B: Find a starting point for a coffee and a grinder

@zach asked for a "find starting place" for a coffee and a grinder: at least a grind, perhaps a ratio, from what others brewed.

## What is known (2026-12-29)

- Visualizer can search the shots of everybody by roaster, coffee and grinder. A shot has the grinder and its setting, dose, yield, time, profile and a rating.
- Searching needs an account. A free one only finds the last two weeks, with at most 200 reads a day. Premium finds everything.
- It answers web pages from anywhere, so Ritual could ask it directly. The Visualizer plugin in Decaid only uploads and imports, and has no search.
- No other service with an open API was found.

## Open

- How somebody signs in.
- Whether there are enough shots of one coffee on one grinder. The search could not be tried without an account.
- The same number is another grind on another grinder of the same model.

## Notes

Looked for other services on 2026-12-29. Nothing found is larger than Visualizer, which says it has 10,800 people and millions of shots. [BrewMark](https://brewmark.io/api/v1/openapi.json) has an open API without an account, with recipes for coffees and conversion between 222 grinders. It doesn't have the Mazzer Philos, and withholds settings for the two Mazzers that it has, because their zero differs between units. It had none of the last four coffees of @zach. Burrfect shows a feed of other people's shots, but no API was found.

@zach tries the search on Visualizer by hand first.

## Links

- https://apidocs.visualizer.coffee/

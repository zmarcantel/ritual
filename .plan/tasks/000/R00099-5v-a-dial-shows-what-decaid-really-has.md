---
id: R00099
title: A dial shows what Decaid really has
kind: task
status: done
parent: R00005
finished: 2026-12-29
---

# R00099: A dial shows what Decaid really has

@zach: turning two dials must not lose the first, and a dial shows what Decaid really has if a change is lost.

## Done when

- Everything a dial changes goes through one rate limiter, for the machine too: the first at once, then the latest every 200ms.
- What Decaid refuses goes back to what it had, and only that.
- Without an answer it stays, and is sent again until there is one.

## Out of scope

- Saying so on screen. That is drawn first.

## Links

- guide/src/routes/kitchen.mdx
- guide/src/routes/drink.mdx

---
id: R00098
title: A change is saved at once
kind: task
status: done
parent: R00005
finished: 2026-12-29
---

# R00098: A change is saved at once

What Ritual keeps was sent half a second after the last change. Whoever pressed a button and then switched to another skin lost it.

## Done when

- The first change is sent at once, and also stars and tastes.
- A dial sends at most one change every 200ms, always the latest.
- Leaving the page saves nothing.

## Notes

@zach: a button is immediate, and leaving is "do not save". It should be a rate limiter that coalesces, and not a timer that batches (2026-12-29).

## Links

- guide/src/routes/kitchen.mdx

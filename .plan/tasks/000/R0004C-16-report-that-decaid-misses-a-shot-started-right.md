---
id: R0004C
title: Report that Decaid misses a shot started right after another
kind: task
status: todo
parent: R0000F
labels: [decaid]
---

# R0004C: Report that Decaid misses a shot started right after another

See R0004B for what happens and why. On 2026-12-25 we found no report of it. The nearest is
[decaid#1479](https://github.com/decentespresso/decaid/issues/1479): the same effect, but because Decaid's own shot screen was
left open, and not in tracking mode.

- Seen on a real Decaid 0.9.5 on 2026-12-25, with its simulated machine and scale. A shot started 0.4 seconds after the last
  one ended. Decaid went to `idle` while the machine was pouring, and the shot ran to 122 g, with a target of 36 g, until it
  was stopped by hand. It wasn't saved. `npm run real` repeats this.
- Then draft an issue. @zach approves the text before it's posted.

## Done when

It's reported.

---
id: R000A8
title: Number fields that fit what's typed
kind: task
status: done
parent: R000A6
labels: [design]
finished: 2026-12-30
---

# R000A8: Number fields that fit what's typed

While a number was typed, a part of it could be cut off, such as the last digit of 2:00. In Safari, a tap also left the cursor in the middle of the old number, so what was typed ended up inside it.

## Done when

- Every number field is as wide as the longest value it can have, and takes no more than that.
- A tap selects the old number, also in Safari.

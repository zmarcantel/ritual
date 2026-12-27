---
id: R0006A
title: Test Ritual inside Decaid's own window on Android
kind: task
status: done
parent: R00002
labels: [testing, ci]
finished: 2026-12-27
---

# R0006A: Test Ritual inside Decaid's own window on Android

The other browser tests look at Ritual in a browser of their own, not in the window that a tablet shows it in. This tests it there: in the pinned Decaid, on an Android emulator, touched as a finger would.

Tried first on a branch of its own: 20 runs, 10 for each tablet, all passed, in 2½ to 3½ minutes each.

## Done when

- It runs on GitHub on the smallest and the largest Decent tablet, each with the Android that they really have.
- It only runs when something changed that could break it, and by hand.
- The developer guide says what belongs in it, and what to do when it fails.

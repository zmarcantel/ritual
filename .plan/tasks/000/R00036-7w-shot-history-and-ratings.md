---
id: R00036
title: Shot history and ratings
kind: task
status: todo
parent: R00005
---

# R00036: Shot history and ratings

Look back at shots and rate them.

## Notes

- Decaid gives at most 100 shots at a time, whatever is asked for (`shots_handler.dart`).
- The shot that was just made is the `shotId` from `ws/v1/machine/shotState`, so there's no need to compare times.

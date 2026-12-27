---
id: R00036
title: Shot history and ratings
kind: task
status: done
parent: R00005
started: 2026-12-27
finished: 2026-12-27
---

# R00036: Shot history and ratings

Look back at shots and rate them.

## Notes

- Decaid gives at most 100 shots at a time, whatever is asked for (`shots_handler.dart`).
- The shot that was just made is the `shotId` from `ws/v1/machine/shotState`, so there's no need to compare times.

Built: stars, tastes and notes on the summary, "Save as my recipe", asking about an unrated drink, and the last five shots of each coffee. Each shot is compared with the last whole one of the same coffee. Comparing by grinder too comes with the grinder records (R00035).

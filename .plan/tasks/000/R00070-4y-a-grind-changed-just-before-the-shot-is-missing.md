---
id: R00070
title: A grind changed just before the shot is missing from its summary
kind: task
status: done
parent: R00005
finished: 2026-12-27
---

# R00070: A grind changed just before the shot is missing from its summary

A change of the recipe takes about a third of a second to get to Decaid. When the shot starts in that time, the summary has the old grind, and "Save as my recipe" doesn't offer the new one.

## Scope

- The shot that Ritual shows, and what it offers to save. Decaid's own copy is right, because it takes that when the shot ends.
- A grind that somebody has typed and not finished, with the keyboard still open, when the shot starts.

## Done when

- The summary has the grind and the dose that Decaid saved with the shot, however late they were changed.
- What the machine did go by, the yield and the temperature, stays as it was when the shot started.

## Notes

- Found by a test that failed about 1 time in 50 when the computer was busy.

Looking for it turned up two more, and both lost the grind itself. When a coffee was chosen and its grind changed right after, Decaid's answer to the first could come last, and Ritual went back to the old grind. And on an iPad, a grind that was still being typed when the shot started was thrown away, because Safari doesn't say that a field is gone.

These concern 0.3 and 0.4 too, not only 0.5.

---
id: R00069
title: Report Decaid's note about leaving a skin, which never goes away
kind: task
status: todo
parent: R0004F
labels: [decaid]
---

# R00069: Report Decaid's note about leaving a skin, which never goes away

When a skin opens, Decaid shows a note at the bottom on how to leave it. It's meant to last 10 seconds, but stays until someone presses it. Until then it covers what's under it, which in Ritual is Stop.

Flutter changed this: a snack bar with a button now stays unless told otherwise. See [the change](https://docs.flutter.dev/release/breaking-changes/snackbar-with-action-behavior-update).

Found with Decaid 0.9.5 on an Android 13 emulator, by the test of Ritual inside Decaid's own window.

## Before reporting

- See that it's still there in the newest Decaid, and that nobody has reported it.
- Show the text to @zach first. Nothing is posted without a yes.

## Done when

- It's reported, and this links to it.

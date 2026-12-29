---
id: R00069
title: Report Decaid's note about leaving a skin, which never goes away
kind: task
status: done
parent: R0004F
labels: [decaid]
finished: 2026-12-29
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

## Notes

Somebody else reported it on 2026-12-28, with the same cause and a fix: [the dashboard tip never closes and hides other messages](https://github.com/decentespresso/decaid/issues/1508). It's still there in 0.9.6-beta.2, by its source. So there's nothing for us to post.

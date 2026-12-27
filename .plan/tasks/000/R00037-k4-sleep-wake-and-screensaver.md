---
id: R00037
title: Sleep, wake and screensaver
kind: task
status: todo
parent: R00006
---

# R00037: Sleep, wake and screensaver

Keep the screen and machine awake while in use, sleep when not, and a screensaver. Schedules, and how long the machine
waits before it sleeps, are R00049.

## Notes

- **Touching Ritual doesn't keep the machine awake by itself.** Decaid's sleep timer starts again on
  `POST /api/v1/machine/heartbeat`, which also says how many seconds are left, and when the machine does something. So Ritual has to
  send it when the screen is touched, but not on every touch. The same timer ends what R00049 schedules.
- Decaid already keeps the screen on while the machine is connected and awake (`display_controller.dart`). Ritual shouldn't
  manage that as well.
- Decaid sets the brightness back on waking only if it was 0. A screensaver that dims has to undo that itself.

Built: the screensaver with photos and a clock, one tap to choose and two to wake, the heartbeat, and the settings page behind the cog. Still open: whether it also dims by day, and on a real iPad whether Decaid's window can pick photos.

Dims by day as well now, and both brightnesses can be set. What it was is kept, and set again each time that Ritual opens. Open: the photo picker on a real iPad.

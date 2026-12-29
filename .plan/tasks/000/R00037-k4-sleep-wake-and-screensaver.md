---
id: R00037
title: Sleep, wake and screensaver
kind: task
status: done
parent: R00006
started: 2026-12-27
finished: 2026-12-29
---

# R00037: Sleep, wake and screensaver

Keep the screen and machine awake while in use, sleep when not, and a screensaver. Schedules, and how long the machine
waits before it sleeps, are R00049.

## Notes

- **Touching Ritual doesn't keep the machine awake by itself.** Decaid's sleep timer starts again on `POST /api/v1/machine/heartbeat`, which also says how many seconds are left, and when the machine does something. So Ritual sends it when the screen is touched, but not on every touch. The same timer ends what R00049 schedules.
- Decaid already keeps the screen on while the machine is connected and awake (`display_controller.dart`). Ritual doesn't manage that as well.
- Decaid sets the brightness back on waking only if it was 0. A screensaver that dims has to undo that itself.

**Built**

- A screensaver that comes and goes with the machine's sleep: somebody's own photos, black, or off, when Ritual stays open and only dims.
- Photos are added from the tablet and removed in the settings, up to 40. Decaid keeps them, so they stay through restarts and updates. The same picture isn't added twice, whatever its file is called.
- A clock that's large, small or off, with the next wake-up below it. The words move a little every minute.
- Dimmed by day and darker from 21:00 to 7:00, and both can be set. The usual brightness is kept, and set again each time that Ritual opens.
- One tap brightens the screen and shows Wake the machine and Just open Ritual, which fade after 10 seconds. A double tap anywhere wakes the machine, also when a tap arrives incomplete.
- After Just open Ritual, the screensaver comes back a minute after the last touch.
- Touching Ritual keeps the machine awake.

**Seen on @zach's iPad mini:** picking photos, photos and wake-up times after Decaid was quit and opened again, the double tap, and 40% by day.

**Still to be seen there:** the brightness at night, a wake-up time that wakes the machine and Ritual, and that picking a photo again is recognized as the same one.

**Ideas, not decided:** leaving out tomorrow's wake-up, low water on the screensaver, an analog clock, and choosing the hours of the night.

**Confirmed by @zach on the iPad mini** (2026-12-28): a wake-up time woke the machine, and it went back to sleep on time. At night the screen is darker, brightens with a tap, and dims again.

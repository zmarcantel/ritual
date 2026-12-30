---
id: R00038
title: Decaid settings and skin switching
kind: task
status: done
parent: R000A6
started: 2026-12-29
finished: 2026-12-30
---

# R00038: Decaid settings and skin switching

Link to Decaid's settings plugin with a working back button, and switch skins.

## Notes

**Embedding it was tried** (2026-12-29, @zach's idea), with Decaid 0.9.5: the settings plugin says that it's meant to be embedded, and Decaid allows its skins to do so. It loads and works in a frame inside Ritual's settings.

- Its "Back to Ritual" opens Ritual once more, inside the frame. Ritual can notice when the frame leaves the plugin's page, and close it instead.
- It's always light, and a long path makes it wider than the space beside the list of settings. The whole width fits better.
- It answers 404 when the plugin is off. Then Ritual has to say so.

**What @zach wants instead of embedding** (2026-12-29), from a list of what Decaid's API has. Ritual sets these itself:

- Brewing: how far ahead a shot stops (`weightFlowMultiplier`), no zeroing during a shot, and what the scale does while the machine sleeps.
- Water: the refill kit, stopping hot water by weight, and how far ahead (`hotWaterFlowMultiplier`).
- Steam: whether the wand is purged at once or after a second tap (`steamPurgeMode`). The API doesn't say what its numbers mean; Streamline has 0 for normal and 1 for two taps.
- Battery: what the tablet is charged to, and the pause at night. Decaid ignores that pause while it always charges. The tablet's own limit can't be read or set through Decaid.
- Plugins: the list, on and off, and their settings, which Decaid describes with a type and a label for each. So they're drawn in Ritual's style. A plugin's own page, such as Auto Flow Calibration's, is opened as it is.
- Updates: automatic or not, and a quiet word in the top bar when there's newer firmware. It isn't installed from here.

Left out: voltage, heater, fan, sensor calibration, and anything that could break Ritual or is for developers. Drawn, not settled.

**Built** (2026-12-29): all of the list above, on the pages Brewing, Milk and Steam, Water, Sleep and Wake, Battery, Plugins, and Updates and About. How far ahead a shot stops is called "Predictive stop".

- Bedtime and Morning are Decaid's, and count for the screensaver's night too. It was 9 PM to 7 AM, and is 10 PM to 7 AM now, as in Decaid.
- Auto Flow Calibration's page refuses to be embedded. It opens in the place of Ritual, and its Close comes back.

**Still to do**

- See on a real machine that "Tap again" waits for a second tap before it purges. Only the mock has done that.
- Whether Ritual gets a way to change to another skin.

Changing to another skin is a task of its own now, and isn't part of v0.6.0 (@zach, 2026-12-30).

Built, and part of v0.6.0. What's left is a check that needs the release, a real machine or time, so it moved to v0.7.0 (@zach, 2026-12-30).

**"Tap again" was seen to work** on the DE1XL (@zach, 2026-12-30): the wand is purged after the second tap.

---
id: R00058
title: Reconnect, firmware and versions in the device panel
kind: task
status: done
parent: R00003
labels: [station, design]
started: 2026-12-27
finished: 2026-12-28
---

# R00058: Reconnect, firmware and versions in the device panel

The panel under the top bar lists the machine and devices, but can't do anything about one that's gone, and leaves out what somebody is asked for when they ask for help. @zach: this is very important.

Without a scale nobody can make an espresso, so Reconnect has to be there from the first drink on.

## Scope

**Reconnect**

- A device that Decaid lists and that isn't connected has Reconnect in its row: solid for the scale, an outline for what you can do without.
- Decaid can only connect to what it sees right now, so it searches first, and then connects.
- It says "Looking…", and then either the device is back, or what to do: "Not found. Turn the scale on and try again.", or "Charge it, then try again." when its battery was low.
- The row keeps its height throughout.
- It's a command of the Station, so that "Scale unavailable" at the bottom of a page can use the same one.

**What was last known**

- A scale that's gone shows its last battery level, as "was 64%".

**Firmware and versions**

- The machine's model, firmware and serial number, from `GET /api/v1/machine/info`.
- A device's firmware, if Decaid says.
- At the bottom: the versions of Ritual and Decaid, and this tablet's address on the network.

## Out of scope

- Tea timers in the panel. They come with Hot Water.
- Pairing a new device. That's Decaid's own screen.

## Done when

- Against the mock, a scale that's off and one that's back in reach both end as the design shows, and so does a thermometer.
- Against a real Decaid with simulated devices, Reconnect brings the scale back.
- On @zach's DE1 and Lunar, Reconnect works after the scale was turned off and on, and the firmware and serial number are the same as in Decaid.
- The mock's routes for searching, connecting and machine info are hand-written, not stubs.

## Notes

On @zach's DE1, the firmware and serial number are the same as in Decaid (@zach, 2026-12-27). Reconnect with the Lunar is still to be checked.

While the machine sleeps, every Reconnect is gray, with "The machine is sleeping" beside it, because Decaid refuses to connect the scale then. The mock refuses it as well.

When @zach's machine woke, the Lunar came back at once (2026-12-27). Turning it off and on and tapping Reconnect is still to be checked, and whether its battery level changes while it stays connected.

## Links

- guide/src/routes/design/shell.mdx, "Machine and devices" and "Reconnect"

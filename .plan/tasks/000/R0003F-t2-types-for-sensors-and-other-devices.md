---
id: R0003F
title: Types for sensors and other devices
kind: task
status: done
parent: R0001B
labels: [station, docs]
started: 2026-12-25
finished: 2026-12-25
---

# R0003F: Types for sensors and other devices

Decaid finds devices as it runs, so we can't list every one when we compile. What we do know is still a type.

- **Ids are types of their own**, such as `SensorId`. An id only ever comes from Decaid, or from storage where we saved
  one that did. It's never written by hand. Scales and grinders get an id type too, but no kind: scales all send the same readings,
  and connected grinders all come from plugins.
- **`SensorKind` has an entry for every sensor that Decaid defines**, and two for those we can't list:

```ts
type SensorKind =
  | { type: "bengle-milk-probe" }
  | { type: "decent-temp" }
  | { type: "difluid-r2" }
  | { type: "sensor-basket" }
  | { type: "debug-port" }
  | { type: "bengle-ebus-tap" }
  | { type: "plugin"; name: string; vendor: string }
  | { type: "other"; name: string; vendor: string }; // from a newer Decaid
```

- **Plugins are checked first**, by their id, which starts with `plugin:`. A plugin can copy a built-in sensor's name
  and vendor. The other kinds are recognised by name and vendor together. The simulated debug port reports a different
  name and vendor from the real one, and both are `debug-port`.
- **A kind doesn't say what a sensor is for.** Several report a temperature, so code that wants the milk's temperature
  can't take the first one that does.

The guide gets an "Understanding Decaid" section, which starts with a page on devices and sensors. It has the rule: when
Decaid defines a sensor, we define it too, and there's always a fallback for those we can't know.

## Done when

- Tests show each kind being recognised, a plugin that copies a built-in sensor, and an unknown sensor.
- A `switch` that misses a kind doesn't compile.
- The guide's page is written.

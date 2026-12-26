---
id: R00021
title: Grinder and sensors shells
kind: task
status: done
parent: R0001B
labels: [station]
requires:
  - R0001E
  - R0003F
started: 2026-12-25
finished: 2026-12-25
---

# R00021: Grinder and sensors shells

Basic shells for the grinder and for sensors, so the Station's shape is complete. The grinder covers both a
connected smart grinder and the grinder records kept for manual grinders; sensors are generic, with a
typed view for kinds such as a thermometer. Proper behaviour comes in later releases.

## Out of scope

How grind settings are defined; that is designed with @zach in v0.3.0.

## Done when

`station.grinder` and `station.sensors` exist, report what the mock says, and are documented as shells.

## Notes

From R0003F, in Decaid 0.9.5: a Bengle's milk probe isn't in `ws/v1/devices`, only in `GET /api/v1/sensors`. So a `SensorId` has to come from that list too, and the guide's page on devices says that there's only one place that makes ids.

## Links

- Requires: [R0001E: Station, connection and capabilities](R0001E-i3-station-connection-and-capabilities.md),
  [R0003F: Types for sensors and other devices](R0003F-t2-types-for-sensors-and-other-devices.md)

---
id: R00043
title: Simulated basket sensor
kind: task
status: done
parent: R00014
labels: [mock]
assignees: [zach]
requires:
  - R00015
started: 2026-12-24
finished: 2026-12-24
---

# R00043: Simulated basket sensor

A small simulated sensor: the basket sensor, with temperature, pressure, weight and flow. It's the first real service in
the mock, and gives the sensors' deviations ([spec deviations](R00044-1t-spec-deviations-in-the-mock.md)) something to work on.

It covers the list of sensors, a sensor's details, its live readings, and its `tare` command, all as Decaid's specs
describe them. An unknown sensor answers 404. A reading that couldn't be made out is `null`, as from the real one.

## Done when

On the virtual clock, a test can set what the sensor measures and see it in the readings, tare it, and ask for a sensor
that isn't there.

## Links

- Requires: [R00015: Mock server core](R00015-2j-mock-server-core.md)

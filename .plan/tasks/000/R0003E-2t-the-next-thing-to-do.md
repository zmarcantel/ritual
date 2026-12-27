---
id: R0003E
title: The next thing to do
kind: task
status: done
parent: R00003
labels: [design]
requires:
  - R0001F
started: 2026-12-27
finished: 2026-12-27
---

# R0003E: The next thing to do

One shared component, in the same place on every screen that makes something, that always shows the one thing to do
next. Espresso, steam, hot water and flush all use it.

Machines with a group head controller can only be started at the group head: a remote request only arms them. Older
machines without one can be started from the tablet. Only one row differs between them, so the layout is the same on
every machine and the space is never empty.

| When      | Without a group head controller                      | With one                                    |
| --------- | ---------------------------------------------------- | ------------------------------------------- |
| Not ready | What's missing: "Heating, 88° of 93°", "Fill the tank" | The same                                    |
| Ready     | A Start button                                       | "Tap the group head to start", not a button |
| Running   | A Stop button                                        | The same: remote stops are allowed          |
| Done      | A Next step button                                   | The same                                    |

- The rows are a tagged union, so that code can't forget one.
- Each operation gives its own wording, and its own idea of ready. For steam, that's the steam heater's temperature
  instead of the group's.
- Whether the machine can be started remotely comes from the Station ([R0001F](R0001F-6r-machine.md)).

## Done when

Tests show every row, for a machine with a group head controller and one without. On a machine with one, nothing looks
like a button that starts it. The guide explains how an operation uses the component.

## Links

- Requires: [R0001F: Machine](R0001F-6r-machine.md)

---
id: R00084
title: Say to tap Stop when the steam ran out of time
kind: task
status: done
parent: R00031
labels: [design]
started: 2026-12-28
finished: 2026-12-28
---

# R00084: Say to tap Stop when the steam ran out of time

Steam that runs out of time isn't over. A DE1 turns it off and waits, for as long as it takes, until somebody taps Stop. Only then it purges the wand. Ritual said "Purging" meanwhile, and looked stuck.

## Scope

- The top bar and the timer say "Tap Stop to purge", on yellow.
- Steam keeps the screen until the wand is purged. Only Stop can be tapped, and any other tap flashes the message.
- The mock machine ends steam as a real one does.

## Done when

- @zach has seen it on the real machine.

## Notes

- From 70 recordings of a DE1XL: all 68 that somebody stopped went to `pouringDone` and purged at once. Both that ran out of time stayed in `puffing`, for 27s and 7s. So the machine's Steam Purge Mode doesn't have to be read or asked for. It was "Normal".
- @zach decided: the same for all steam, because telling milk from cleaning by the page isn't safe. Nobody can go on to the next drink without purging.
- To check on the real machine: that Ritual's own Stop starts the purge too, and not only the one on the group head.

- @zach: steam that somebody stops purges by itself, so the screen isn't locked then. The lock is only for steam that ran out of time, and ends when the purge begins.

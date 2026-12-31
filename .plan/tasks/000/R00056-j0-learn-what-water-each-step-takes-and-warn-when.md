---
id: R00056
title: Learn what water each step takes, and warn when there isn't enough for this drink
kind: task
status: done
parent: R000A6
labels: [station]
requires:
  - R00055
started: 2026-12-29
finished: 2026-12-31
---

# R00056: Learn what water each step takes, and warn when there isn't enough for this drink

Ritual says that there isn't enough water for the drink that was picked, before the beans are ground (@zach). It counts what the drink would leave against Block at, so it also warns above Warn at.

## Scope

A moving average, in millimeters of the tank, for each step and its size:

- espresso: for each gram of dose plus yield
- steam: for each ml, which is seconds × flow
- hot water: for each ml
- cleaning: for each kind, such as one flush

It waits for the level to be still, skips a step during which the level went up, and says nothing about a drink until each of its steps has been measured a few times. After the shot, only what's still to come counts.

A tap on the group head still works, and Ritual doesn't stop that shot. Cleaning is measured too, but never held back.

## Done when

- Against the mock, a drink that would end below Block at replaces the next step with "Add water", and one that wouldn't doesn't.
- A refill in the middle of a step doesn't change the averages.
- On a real DE1, the estimate for a milk drink is close enough to be useful. @zach decides what that is.

## Notes

Built and tested against the mock. It learns from every drink, so @zach's own use measures it too. Two numbers are guesses until R00054: the level counts as still after 3 seconds within 0.3mm, and an estimate shows after three times.

Built, and part of v0.6.0. What's left is a check that needs the release, a real machine or time, so it moved to v0.7.0 (@zach, 2026-12-30).

**It has learned nothing on the real machine yet** (2026-12-30): after a flat white with v0.6.0, Decaid has no `waterUse` of Ritual. Why is not known. The level that the real machine reports has to be recorded during a drink.

**The level is read when the machine starts** (@zach, 2026-12-30), and what one step leaves is what the next one starts with. After the last one it is read 10 seconds later. It no longer has to stand still. Whether that was why nothing was learned is not known until a drink was made with it on the real machine. Asleep, the level moves by 0.04mm.

**Why nothing was learned** (recorded on the DE1XL, 2026-12-30, with an espresso, steam and a flush): while the machine runs, the level that it reports jumps by 2mm to 4mm. Ritual takes a rise of more than 1mm for a refill, and skips the step. So it skipped all of them.

Reading it 10 seconds after a step wouldn't be right either. The level reads too low at first, and climbs back for 3 to 4 minutes: 10.9mm 10 seconds after the flush, and 12.4mm 4 minutes later. All three together took about 1.6mm, from 14.0mm.

**The fix** (@zach, 2026-12-30), which replaces the paragraph above on the 3 to 4 minutes and the 1.6mm: the swinging is over within about 5 seconds, and what comes after is a slow creep that goes on for an hour or more. The early reading fits the water that the pump counted: 88ml and 3.3mm for the shot. So each step is still measured by itself, 10 seconds after the machine stops or when the next one starts, and drinks made back to back count. The level while the machine runs is ignored, also for the low warning, and a refill is a rise of 5mm or more while it stands still. The recording is a test.

Still to see: whether steam soon after a shot is measured too low. In the recording it came to 0.4mm.

**It learns on the real machine** (2026-12-30): a latte, a second steam and a flush were all measured. The shot took 3.0mm, and the pump counted 80ml, which fits again. Steam soon after a shot reads too low: 0.6mm for about 29ml, where 1.1mm was expected.

**The level between drinks can't be trusted to a few mm.** It's measured by an air pressure sensor (https://decentespresso.com/docs/water_level_sensor_calibration_for_v10_to_v13_machines, for older machines). It crept up to 8.2mm after the drink, fell to 4.8mm within seconds a minute after the machine went to sleep, and to 0.5mm an hour later. Lifting the tubes out and back brought it to 2.4mm, and the tank really was very low. The drops of the steps add up to that 4.8mm. After a refill it reads 45mm. So a low warning can come late. Whether Ritual should count down from what each step took is open, until more drinks are recorded.

**Every step of a milk drink has been measured often enough** (2026-12-31), after two more lattes with a flush on the DE1XL. Espresso came to 1.0mm and 2.5mm, steam to 1.3mm and 1.1mm, and a flush to 1.2mm and 1.1mm. For a latte of 20g and 36g with a flush, Ritual now expects about 4.5mm. The second latte took 3.5mm, from just before it until the level was steady again. The first can't be judged that way: after warming up the level moved by itself, by more than that. Steam soon after a shot needs no correction.

Still open is whether that's close enough, which @zach decides. No refill has been measured yet.

## Links

- Requires: [R00055: Warn and block when the water is low](R00055-3l-warn-and-block-when-the-water-is-low.md)
- guide/src/routes/design/water.mdx

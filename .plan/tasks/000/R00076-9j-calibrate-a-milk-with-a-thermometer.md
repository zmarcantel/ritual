---
id: R00076
title: Calibrate a milk with a thermometer
kind: task
status: in-progress
parent: R00031
labels: [design]
started: 2026-12-27
---

# R00076: Calibrate a milk with a thermometer

Steam a weighed amount of a milk once, say how hot it got, and from then on Ritual knows how long to steam any amount of it. How fast milk heats up depends on the milk, the machine, and the steam's flow and temperature, so without this the times are estimates.

It's one of the features that the README highlights (R00057).

## Scope

- Four steps in one sheet, with one thing to do on each: zero a cold pitcher, add about 120g of milk, say what the thermometer shows (4° to begin with), steam to about 60° by it, and say the highest temperature it got to.
- It asks whether that's the milk's usual temperature. With Yes, which is chosen to begin with, that milk's drinks start from it too, and not from 4° (@zach).
- The result says what it means for a drink, before and after, and names every drink whose own steam time it replaces. Nothing changes until Save.
- It's for one milk, and can be used for the others that aren't calibrated too. That starts off, because it isn't measured yet (R00052).
- The steam's flow and temperature are kept with it. With others, Ritual says that the time may be off.
- A quiet nudge on the Milk step, until the milk is calibrated or somebody sets its time.
- It never stops the steam by itself, apart from a limit of 120s, because the thermometer decides.
- Calibrating in the middle of a drink leaves the drink alone.

## Out of scope

- The heat that the pitcher takes, and correcting for another flow or temperature. Both have to be measured first (R00052).

## Done when

- The whole of it works against the mock.
- On @zach's DE1, a milk is calibrated, and another amount of it then ends at the right temperature.

## Notes

Built, and tested against the mock. Not recorded as tried on a real machine yet.

**Suggested, not decided:**

- Ask again when the result is very different from before, and start without a temperature filled in, so that a guess doesn't pass for a reading.
- A way back to the estimate.
- The warning about another flow on the Steam tab too, because it can be changed there.

@zach decided (2026-12-28): steam starts at 0.8ml/s and 160°, and not at Decaid's 150°. Decent recommends 160° to 165°. What's already kept stays as it is.

@zach chose from two pictures: the button to Steam settings, on the Milk step, says the flow and the temperature.

## Links

- guide/src/routes/design/calibration.mdx
- guide/src/routes/design/open.mdx, "Calibration"
- guide/src/routes/drink.mdx, "Calibrating a milk"

---
id: R00079
title: Widgets on the screensaver
kind: task
status: done
parent: R000AD
finished: 2026-12-31
---

# R00079: Widgets on the screensaver

The clock is the only thing on the screensaver besides the picture. Others could be put in a corner or in the middle, in the same way. An idea of @zach, not decided.

## Scope

Ideas so far, none of them decided:

- The water level, above all when it's low.
- The next wake-up time, which is below the clock now.
- How many shots today, or other totals (R0006F).
- The weather. It needs the network, a source, and the place where the tablet is.

## Done when

It's designed, and somebody can choose what's shown and where.

## Notes

- Decaid lets go of the scale while the machine sleeps, so nothing about the scale can be live.
- Everything has to drift, as the clock does, so that it doesn't burn into the screen.

- Places: the four corners and the middle (@zach). On a tap, the buttons need the lower part.
- **Weather:** Open-Meteo needs no key, covers the world, and answers a browser. It's for non-commercial use and wants a link to it beside the data. It finds places by name. Postal codes worked for New York and London, but not for Berlin, Tokyo or Toronto.
- **Where the tablet is:** Decaid asks for the location only up to Android 11, for Bluetooth, and nothing in it passes the question on from a skin. On an iPad it isn't tried. Going by the network's address is imprecise and tells one more service. So a city that somebody types is the most reliable.

- To begin with, only the clock (@zach).

- **Weather sources behind one interface** (@zach): Open-Meteo everywhere, and a better one where there is one, first the US National Weather Service. That answers a browser without a key too, and says "Data Unavailable" outside of its area, so Open-Meteo can take over. It says that a key will be needed in the future.

**Three designers drew a family each** (2026-12-30). @zach likes two: "Every line counts", round drawings in which each line is real data, for the water, the month and the bag or bags; and "One horizon", in which everything stands on a thin line, for the clock and the weather.

**A clock that's low and in the middle is a must** (@zach). His idea for the places, not decided: four corners (small), top and bottom (medium), and the center (large). The two designers now work on one family together.

**After seeing them together** (@zach, 2026-12-30):

- The two families as one are the way to go on.
- No last shot, no cups for the drinks, and no tea timer: nobody makes a tea and then puts the machine to sleep.
- A count of drinks, by day, week and month: all at once or a choice, not decided. It has to blend in with the others.
- Rules for what can't be there together, such as the large center with the bottom center. Maybe also the bottom center with the bottom corners.
- The warning is right below a clock that's large and in the center. With the low clock, warnings and messages could stack upwards from its line.
- Widgets don't rely on the picture behind them. They're tried on somebody's own photos and not only on paintings.

**The layouts are chosen** (@zach, 2026-12-30). Somebody picks one of five, so there are no rules to learn:

- **Low:** the clock below a line across the screen, and the two bottom corners.
- **Wide:** one wide widget below that line, and the two top corners.
- **Center:** the large clock, and the two bottom corners.
- **Corners:** up to four small ones.
- **Picture:** nothing but the picture. Warnings still come.

How dark it is below the line is a setting. A widget may cover a face, but there has to be a layout that leaves the middle free.

**Maintenance** is a widget too: when the next cleaning is due. A ring with a piece for each day is liked, and a second design is being drawn. The count of drinks isn't settled: bars and dots only look good with many drinks, and at home it's 2 or 3 a day. Plain digits are understood at once, but boring.

**Warnings supersede statuses** such as the wake-up time (@zach): they're below the clock in every layout, in the place of what's there. They don't stack upwards from the line.

**Maintenance is the ring** with a piece for each day (@zach). The count of drinks should be elegant and not artful: none of the drawings so far.

**Fun insights instead of a count of drinks** (@zach, 2026-12-30). How many there were today is of no interest: at home it's about the same number every day, and a café is closed when the machine sleeps.

**Decided on the insights and the warnings** (@zach, 2026-12-30):

- Facts and achievements from somebody's own history, such as the longest streak or the 200th shot. There have to be so many that they don't keep repeating.
- **Warnings have a place of their own that's always there.** It dodges the widgets, so where it is depends on the layout: below the clock, and without a clock at the bottom in the middle.
- A cleaning that's due can be said there too, and can be turned off. Ritual doesn't know when one is due yet, only when each was last done: so somebody has to be able to say how often. Where that's set isn't decided.
- Whether the round widgets keep the line below them isn't decided.

**Maintenance counts up** (@zach, 2026-12-31): the days since the last cleaning, out of how many there may be, and not the days that are left. So people are prompted to do it early. How often is set on the Clean tab, for each cleaning: "Remind me", starting with Never. The widget and the warning both follow that.

**Still open:** the round widgets most likely lose the line below them, without a setting. And whether widgets go black and white when the picture does.

**After the last huddle** (2026-12-31). From @zach:

- Widgets are justified to the side that they're on, so those on the right end at the right.
- Maintenance is worded by how often it's due: with a cleaning every day, it says whether it was done today.
- The Clean tab can mark a cleaning as done, which starts the count again. A run without detergent may not start it again.
- How dark the corners are could be a setting, like the part below the line.

Open: how the water says what it's good for, since a ristretto and an americano don't take the same.

More decisions of @zach, 2026-12-31:

- Only a run **with detergent** starts the count of days again, unless somebody changes that.
- **Shade behind the widgets** has two settings, top and bottom, so a side without widgets isn't darkened.
- The warning keeps its words, "Water will be low at next wake": it's a hint that saves frustration later, and not a demand.
- The water as a **percentage** of a usual refill, which Ritual learns. An idea, being drawn.

**The water is a percentage** (@zach, 2026-12-31), with "31mm of water" below it. 100% is a usual refill, which Ritual learns from the jumps in the level. 0% is where drinks are blocked. It's in steps of 5% and always rounded down, for safety. Until a few refills were seen, only the millimeters are shown.

**Buttons and widgets** (@zach, 2026-12-31): the buttons that a tap brings don't cover a widget at the bottom right. In Low, they go above the line. In Center and Corners there's no room above that widget, so they're in the middle.

**Fonts**, an idea of @zach: one for the clock and one for all other widgets, out of a few good ones that come with Ritual. Being drawn.

**Decided** (@zach, 2026-12-31): fonts for the clock (Geist, Outfit, Fraunces, Instrument Serif, Oswald) and for all other widgets (Geist, Newsreader, JetBrains Mono). What's at a place is chosen from a dropdown, because a row of buttons doesn't scale to more widgets. The totals over time (R0006F) and the insights are one piece of work.

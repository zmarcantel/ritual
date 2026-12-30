---
id: R000A3
title: A new look for Setup, Brew and Milk
kind: task
status: done
parent: R00006
labels: [design]
assignees: [zach]
started: 2026-12-30
finished: 2026-12-30
---

# R000A3: A new look for Setup, Brew and Milk

Setup, Brew and Milk do what they should, but became ugly over time. They get a new design, made in rounds of pictures before any code. The Steam tab
gets Milk's look with it.

## Decided

- It's part of this release.
- **Milk:** one wide band that fills up to a line, first with milk and then with steam, instead of the rings.
- **The pitcher** is only shown once the steaming is done, simple and in one color, and shows how much foam there is.
- What goes in the cup and what stays in the pitcher is never in grams, because one would have to pour on the scale. By volume, if at all.
- **The top bar** still says Tap Stop to purge: the machine waits for Stop, so that somebody is there.

Setup gets two columns: the choices at the left, and the dose above the grind at the right, as in the designer Eli's version. The dose gets the same
band as the milk.

The pitcher is low, without a handle, with a slanted rim and a short spout, and has no numbers: version A of the designer Ana's.

Nothing is adjusted on Brew any more: temperature and yield are set on Setup.

Dose, yield and temperature are a row of three values under the dose's band. A tap opens a small panel to change one, with what it was and Reset.

The last 2g of the dose take about 20% of its band, on a smooth curve without a mark, so that a single bean is seen. Milk and steam fill evenly.

**The grind** is a scale with notches that turns under a fixed mark, and closes up toward both ends like a grinder's collar, without a box. One notch is one step
of the grinder. It's dragged, or tapped anywhere at one side for one notch. There's no minus and plus.

**The dose's edge** is flat for now. The band turns green at the target, and what's over spills out of its end in yellow.

**Green means that one can stop now:** the dose and the milk turn green at their target, once the weight has settled, with the words On target. What's over is
yellow, for steam too.

**The milk's edge** is made of several small waves that overlap, always there, and never pushed by a reading of the scale: "Open water".

**Steam's target is a window** of a second to either side, since nobody stops it to the second. The band flashes clearly there, maybe three times.

**Brew** keeps its layout before and during the shot: weight and time large, yield and temperature at the right edge, where pressure and flow are while it pours,
and the chart below with the last shot behind. A dashed line, with a gray label, says when the last shot ended. Stop is as wide as on Milk.

The label of that line is "Previous: 22s".

Steam flashes once a second, at a second before its target, at it and a second after, and makes no sound. The headline counts Stop in 3, 2, 1 before that, and
then says Stop now. Stop is an outline until then, and tapping it ends the flashes.

**The whole set was approved** on 2026-12-30, with these points:

- After steam was stopped on time, the page says "Pour the milk into the cup", and shows the pitcher and Finish.
- Stop is solid red on Brew all the time, since a shot normally stops by itself. For steam it's an outline until "Stop now".
- Milk's row and the Steam tab have value buttons that open a panel, like Setup, instead of a minus and a plus each.
- Without a scale, the dose's band shows the target weight and nothing under it.
- The dose's edge is flat and moves smoothly all the way. Ticks for single beans and slices in different shades were tried, and aren't wanted.
- The labels under a band end where the band ends.

**Setup has no Zero button**, with or without coffee: the scale in front of people has its own, and Ritual sees when it's pressed. The band starts level with
the list beside it. Milk keeps Zero, in the headline's row.

Brew has no Zero button either: a shot zeroes the scale by itself when it starts.

**Setup's dose band is lower, 140px**, so that everything beside the list has room to breathe: the band starts level with the list, the grind's scale ends level with it, and what's between them is spread evenly. The band was 216px at first, which looked heavy.

## Open

Nothing. A Bengle's built-in scale may need a way to be zeroed on Setup, which is a task of its own.

## Done when

- Setup, Brew, Milk and the Steam tab have the design that was chosen, dark and light, with and without a scale, and with the tablet's own Start button.
- The guide shows and explains it.

## Notes

**Built** (2026-12-30), and seen on GitHub: 427 tests in four browsers, a real Decaid, and Android at the sizes of two tablets. With its own Start button it was only tried in the mock.

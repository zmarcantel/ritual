---
id: R00035
title: Coffees and grinder records
kind: task
status: done
parent: R00005
started: 2026-12-27
finished: 2026-12-28
---

# R00035: Coffees and grinder records

Beans, batches and grinder records.

## Notes

This is where a record is first written, unless v0.3.0 needs it sooner. How it's stored is in
[R0002C](R0002C-03-how-should-grind-settings-be-defined.md): Ritual's whole grinder in `extras.ritual`, and Decaid's own fields made from it.

**An update replaces all of `extras`** (Decaid 0.9.5), so send back whatever else is in there: it can be another skin's.

The screen for updating a grinder is also where these are settled:

- **A record that something else changed.** Ritual opens the screen by itself, and nags for as long as it isn't settled, but never
  blocks making coffee. It shows each field that differs, with Ritual's value and Decaid's, and the person picks. Saving
  writes both, so that they agree again.
- **A record that Ritual didn't make.** It has nothing in `extras.ritual`, so it starts from Decaid's fields, with all of `model` as the
  model, and the person fills in the brand and the rest.

It never opens by itself while the machine is doing something: that has the screen (R0002D). It waits until the machine is done.

**Coffees and bags are done**: the Coffee tab, choosing one on Setup, a recipe for each, and counting bags down. Still to do: grinder records and the
screen for them, a grind for each grinder and coffee, and "Open in DYE2".

Ritual's recipe for each coffee is in its own storage for now, not in DYE2 as the design says. That can be decided once it's clear what DYE2 keeps.

**Grinder records are done too**: adding, editing and removing them, several sets of burrs, a grind for each set and coffee with a guess for a new one, and settling a record that another app changed. Only DYE2 is left ("Open in DYE2", and recipes there), which needs an answer first: it doesn't come with Decaid. See Open questions in the design guide.

**DYE2 does come with Decaid**, although it isn't in Decaid's source: the release adds it. It's on unless somebody turned it off, and it takes each dose out of the bag, so Ritual only does that when DYE2 doesn't. Left to decide: whether "Open in DYE2" is worth having when it can't open one coffee, and whether recipes go there.

**"Open in DYE2" is dropped.** Only one question is left: whether a coffee's recipe goes to DYE2.

The list has what was brewed the most in the last 30 days first, three at most, and then every coffee by roaster. It goes by time and not by a number of shots, so that a big bag that's finished doesn't stay on top. "Add a coffee" has its own place below the list. The Coffee tab and the chooser in a drink share one list, `CoffeeList`.

The last question is answered: recipes are shared through DYE2. That is a task of its own in 0.5.

- A coffee without an open bag gets one without a weight by itself, and Setup says "No open bag." until its first shot (@zach, 2026-12-29).

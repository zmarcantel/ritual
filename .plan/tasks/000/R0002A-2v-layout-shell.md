---
id: R0002A
title: Layout shell
kind: task
status: done
parent: R00003
labels: [design]
assignees: [zach]
requires:
  - R00026
started: 2026-12-26
finished: 2026-12-28
---

# R0002A: Layout shell

The app's layout, for a tablet held sideways. Decided with @zach on 2026-12-23, and explained in the developer guide's
page on screens and sizes:

- Landscape tablets share one design, made for 1133 × 744: an iPad mini, at full size. Other tablets scale it to 744
  tall, and something flexible uses the extra width they have, up to 1246.
- Phones, and tablets held upright, are companions. They can have entirely different screens, needn't be consistent
  with the tablet, and needn't do everything. They come after v1.0.0.
- Components, such as buttons and dials, look and behave the same everywhere. Which ones are shown is what differs.

So the layout only leaves room for companions: the shell picks which set of screens to show, and what's shared is the
Station and the components, not the screens.

## Done when

The shell fills every tablet in the guide's list without scrolling or cutting anything off, and scaling has been seen
to work in Decaid on a real tablet.

## Links

- Requires: [R00026: What should Ritual's visual identity be?](R00026-0a-what-should-ritual-s-visual-identity-be.md)

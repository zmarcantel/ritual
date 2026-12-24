---
id: R0003A
title: Contain errors so the screen never freezes
kind: task
status: todo
parent: R00001
labels: [station]
---

# R0003A: Contain errors so the screen never freezes

In Solid, an error that nothing catches stops every update on the page, not only in the component that threw it. While
a shot is pouring, that would leave the screen showing old readings as if they were live. Solid's `<Errored>` catches
an error, shows a fallback in place of what failed, and tries again when its data changes.

Tried on Solid 2.0.6, in a production build: without `<Errored>` the whole page froze, and with it only the failed
part did.

## Scope

- One `<Errored>` around the whole app, whose fallback says that something went wrong and offers a way to recover.
- A reusable one for each major section of a screen, so the rest stays live.
- The error is logged, so it can be found later.
- The developer guide says when to add one.

## Done when

Tests show that an error in one section leaves the others updating, that the section recovers when its data is good
again, and that an error anywhere else shows the app's fallback instead of a frozen screen.

## From the audits

Tried by the Solid audit. We haven't repeated these yet.

- `<Errored>` doesn't catch an error in an effect's first function, or in an event handler or a WebSocket's. Those don't
  freeze the page, but the effect stops, or the message is lost, with nothing on screen to say so.
- Nothing throws when a channel goes silent ([R0001D](R0001D-76-decaid-transport.md)), so `<Errored>` can't help there either.

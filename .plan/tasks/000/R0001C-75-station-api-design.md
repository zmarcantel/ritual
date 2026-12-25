---
id: R0001C
title: Station API design
kind: task
status: in-progress
parent: R0001B
labels: [station, docs]
started: 2026-12-25
---

# R0001C: Station API design

Write down the Station's shape before building it: devices, reactive getters, commands, `refresh()` for a
fresh read from the device, `until()` for waiting on a condition, and how capabilities appear and
disappear. Reviewed with @zach before the devices are built.

## Done when

The design is a page in the developer guide, and @zach has reviewed it.

## Points to settle

- **Classes or functions.** A device can be a class with `#private` fields, or a function that returns an object with
  getters. Both hide the data behind a device from the screens, and components use both the same way. Show one device
  written each way, and let @zach choose.
- **Where devices are kept.** Plain data that changes often, such as pressure and temperature, goes in a store. A
  device itself goes in a signal, since it's swapped as a whole when it connects or disconnects. A store must not hold
  a class instance: it hands back a proxy rather than the real object, and reading a `#private` field through a proxy
  throws. Tried on Solid 2.0.6. The page should explain this for a reader who is new to Solid.

## From the audits

Tried by the Solid audit on 2.0.6. We haven't repeated these yet.

- **Waiting on a request can freeze live readings, with no error.** If a memo fetches something and depends on a live
  reading, Solid holds back every later reading until the answer comes. Suggested rule: live readings never feed a memo
  that waits.
- **So can a command.** If one of Solid's `action`s writes to a live value, nothing on screen moves until it finishes.
  Suggested: commands are plain `async` methods that never write to live values, and the machine's own message confirms
  them.
- **How a message is stored decides how much updates.** `reconcile(message, "id")` only updates what changed, and removes
  what the new message left out.
- **A class with `#private` fields can't be faked** by an object of the same shape, which the fake Station
  ([R00022](R00022-t5-fake-station-for-component-tests.md)) needs, unless the screens depend on an `interface`.
- **Who owns the Station**, and closes its connections, has to be decided too.

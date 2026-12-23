---
id: R0003C
title: Mock fault injection
kind: task
status: todo
parent: R00014
labels: [mock, testing]
requires: [R00015]
---

# R0003C: Mock fault injection

A general way for a test to make the mock go wrong, at a chosen moment, in a way that repeats exactly. The named
scenarios are then built from it, and a test can also cause a fault of its own.

A test registers one or more callbacks. The virtual clock runs each of them on every tick, and a callback can:

- return a fault to inject now, or
- change its own state, so that the next request or stream update meets the fault.

```ts
// The scale goes quiet from 8 to 11 seconds into the shot.
mock.faults.add(({ now }) => (now >= 8_000 && now < 11_000 ? { channel: "ws/v1/scale/snapshot", silent: true } : undefined));
```

The names are only a sketch.

## Faults to support

- **Requests:** an error status, a slow answer, no answer, a dropped connection.
- **Streams:** silence, a delay, a dropped connection, a refused reconnect, and messages that are repeated or out of
  order.
- **Bad data:** a missing field, a value the specs don't list, or something that isn't JSON. Decaid's specs are known to
  leave out some machine states ([decaid#1434](https://github.com/decentespresso/decaid/issues/1434)).

Trouble in the machine itself, such as an empty tank, isn't a fault here. It belongs to the simulated machine and scale,
though a callback can cause it.

## Points to settle

- A test can send several requests without moving the clock, so "fail the second request" needs a callback that also
  runs on each request, not only on each tick.
- The mock validates everything it sends. Bad data sent on purpose has to skip that, without hiding a real mistake in
  the mock.
- Random faults need a seed that's printed when a test fails, so the failure can be repeated.

## Done when

Tests show at least one fault of each kind: a request, a stream, and bad data. The same test run twice gives the same
result, and removing a fault returns the mock to normal.

## Links

- Requires: [R00015: Mock server core](R00015-2j-mock-server-core.md)

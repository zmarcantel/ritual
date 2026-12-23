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

A way for a test to make part of the mock misbehave, exactly the same way each time. The named scenarios (R00019) are
built from it, and a test can also write a fault of its own.

A fault is an object that implements `Fault` for one simulated service, such as the scale. It holds its own state, and
is given the service it's attached to, which it can read and change. The names below are only a sketch.

```ts
// Every third message from the scale is null.
class NullEveryThird implements Fault<ScaleMessage> {
  #sent = 0;

  onSend(message: ScaleMessage) {
    this.#sent++;
    return this.#sent % 3 === 0 ? null : message;
  }
}

// After 8 seconds, the scale's weight sticks at 12 g.
class StuckWeight implements Fault<ScaleMessage> {
  constructor(private scale: MockScale) {}

  onTick(now: number) {
    if (now > 8_000) this.scale.state.weight = 12;
  }
}

mock.scale.use(() => new NullEveryThird());
mock.scale.use((scale) => new StuckWeight(scale));
```

## Design

- **Two hooks, both optional.** `onTick` runs on every tick of the virtual clock. `onSend` runs when the service is
  about to send a response or a message, and returns what to send instead.
- **Changing the service's `state` makes the simulated world wrong**, for everything that uses it: a wrong weight also
  affects when the machine stops the shot. **Changing the message makes only what Ritual receives wrong.** `onSend` gets
  a copy, so it can't change `state` by accident.
- **Values that the specs don't allow belong in `onSend`.** The mock validates each message just before the faults run,
  so its own mistakes are still caught.
- **A service can have several faults. They all run, in the order they were added**, each given what the one before it
  returned. If one drops a message, those after it don't see it.
- **Other ways to combine faults are faults themselves**, which wrap others: `inTurn(...)` takes them one after another,
  and `atRandom(seed, ...)` picks one. A random one prints its seed when a test fails, so the failure can be repeated.
- **A fault covers its whole service.** Each message says which endpoint it's for, so a fault can act on only one.
- **Removing a fault stops it, but doesn't repair the `state` it changed.** Each test starts with a new mock.
- A fault that involves more than one service can be given the mock instead of one service.

## Faults to support

- **Requests:** an error status, a slow answer, no answer, a dropped connection.
- **Streams:** silence, a delay, a dropped connection, a refused reconnect, and messages that are repeated or out of
  order.
- **Bad data:** `null`, a missing field, a value the specs don't list, or something that isn't JSON. Decaid's specs are
  known to leave out some machine states ([decaid#1434](https://github.com/decentespresso/decaid/issues/1434)).

## Points to settle

- How `onSend` asks for something other than a changed message, such as a delay or a dropped connection.

## Done when

- Tests show at least one fault of each kind: a request, a stream, and bad data.
- Tests show a fault that changes a service's `state`, two faults on one service running in order, and `inTurn` and
  `atRandom`.
- The same test run twice, with the same seed, gives the same result.
- The guide explains how to write a fault.

## Links

- Requires: [R00015: Mock server core](R00015-2j-mock-server-core.md)

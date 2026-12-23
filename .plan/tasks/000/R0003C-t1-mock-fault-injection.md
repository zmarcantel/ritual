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
is given the service it's attached to, which it can read and change. The core (R00015) already has the `Outcome` types,
in `mock/outcome.ts`, and calls one `onTick` and one `onSend` for each service. This task puts faults behind those two.
The names below are only a sketch.

```ts
// Every third message from the scale is null.
class NullEveryThird implements Fault<ScaleMessage> {
  #sent = 0;

  onSend(message: ScaleMessage): Outcome<ScaleMessage> {
    this.#sent++;
    return this.#sent % 3 === 0 ? tampered(null) : value(message);
  }
}

// After 8 seconds, the scale's weight sticks at 12 g.
class StuckWeight implements Fault<ScaleMessage> {
  readonly #scale: MockScale;

  constructor(scale: MockScale) {
    this.#scale = scale;
  }

  onTick(now: Millis): undefined {
    if (now > seconds(8)) this.#scale.state.weight = grams(12);
  }
}

const scale = mock.add(new MockScale());
scale.use(() => new NullEveryThird());
scale.use((scale) => new StuckWeight(scale));
```

## Design

- **Two hooks, both optional.** `onTick` runs on every tick of the virtual clock. `onSend` runs when the service is
  about to send a response or a message. Both return an `Outcome`, though `onTick` usually returns nothing. If it does
  return one, that happens between messages: a dropped connection, or an extra message.
- **Changing the service's `state` makes the simulated world wrong**, for everything that uses it: a wrong weight also
  affects when the machine stops the shot. **Changing the message makes only what Ritual receives wrong.** `onSend` gets
  a copy, so it can't change `state` by accident.
- **Values that the specs don't allow belong in `onSend`, as `tampered`.** The mock validates each message just before the
  faults run, so its own mistakes are still caught, and again after them if what they return is a `Value`.
- **A service can have several faults. They all run, in the order they were added**, each given what the one before it
  returned. A `Value` goes on to the next fault. Anything else ends the chain, because there's no longer a message that
  the next fault can rely on. A delay from earlier in the chain still applies, so a slow scale that also sends `null`
  has the slow fault added first.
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

## What a hook returns

```ts
/** What a hook asks the mock to do. */
type Outcome<Message> = Value<Message> | Oops;

/** Send this, perhaps late, or more than once. */
interface Value<Message> {
  readonly type: "value";
  readonly message: Message;
  readonly delay?: Millis;
  readonly copies?: number;
}

type Oops = Tampered | Disconnect | Silence | Status | Raw;
/** A message body we've messed with. It might still be valid, but nothing promises that it is. */
interface Tampered { readonly type: "tampered"; readonly body: unknown }
interface Disconnect { readonly type: "disconnect" }
interface Silence { readonly type: "silence" }
/** An error from the service. */
interface Status { readonly type: "status"; readonly status: number; readonly body: unknown }
/** Text that isn't even JSON. */
interface Raw { readonly type: "raw"; readonly text: string }

interface Fault<Message> {
  onTick?(now: Millis): Outcome<Message> | undefined;
  onSend?(message: Message): Outcome<Message>;
}
```

- **Each case is a type of its own.** TypeScript removes types before the code runs, so `type` is the tag that a Rust
  enum would keep for us. It's checked by the compiler: a misspelled one doesn't compile.
- **`Value` or `Tampered`:** a fault can change a message and still return a `Value`, as long as it has the right type.
  `Tampered` is for anything else, so the compiler stops a fault from sending the wrong shape by accident.
- Faults use typed helpers, such as `value(message)`, `tampered(null)`, `disconnect()` and `status(503, body)`,
  instead of writing the tag.
- Code that handles an `Outcome` or an `Oops` covers every case, and ends with a `never` check, so that adding a case
  doesn't compile until it's handled everywhere.
- `status` only makes sense for a request, and `copies` only for a stream. The core throws if they're mixed up. To decide
  here: whether to give requests and streams an outcome type each, so that it wouldn't compile.
- Times and weights have types of their own, so that seconds can't be passed as milliseconds.
- **A mistake in a fault or in the mock is thrown, not returned**, like a panic in Rust. The mock catches it and fails
  the test with it. It's never sent to Ritual.

## Done when

- Tests show at least one fault of each kind: a request, a stream, and bad data.
- Tests show a fault that changes a service's `state`, two faults on one service running in order, and `inTurn` and
  `atRandom`.
- A test shows that an error thrown inside a fault fails the test, and that Ritual never receives it.
- The same test run twice, with the same seed, gives the same result.
- The guide explains how to write a fault.

## Links

- Requires: [R00015: Mock server core](R00015-2j-mock-server-core.md)

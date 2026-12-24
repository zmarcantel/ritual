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
is given the service it's attached to, which it can read and change. The core (R00015) already has the
outcome types, in `mock/outcome.ts`, and calls one `onTick`, `onReply` and `onPush` for each service. This task puts
faults behind those. The names below are only a sketch.

```ts
// Every third message from the scale is null.
class NullEveryThird implements Fault<ScaleRoute, ScaleChannel> {
  #sent = 0;

  onPush(push: Push<ScaleChannel>): PushOutcome<Push<ScaleChannel>> {
    this.#sent++;
    return this.#sent % 3 === 0 ? tampered(null) : send(push);
  }
}

// After 8 seconds, the scale's weight sticks at 12 g.
class StuckWeight implements Fault<ScaleRoute, ScaleChannel> {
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

- **Three hooks, all optional.** `onTick` runs on every tick of the virtual clock, `onReply` when the service is about
  to answer a request, and `onPush` when it's about to send a message on a channel. Each returns an outcome, though
  `onTick` usually returns nothing. If it does return one, that happens between messages: a dropped connection, or an
  extra message. A fault that affects both requests and channels, such as "everything is slow", has two short methods.
- **Changing the service's `state` makes the simulated world wrong**, for everything that uses it: a wrong weight also
  affects when the machine stops the shot. **Changing the message makes only what Ritual receives wrong.** `onReply` and
  `onPush` get a copy, so they can't change `state` by accident.
- **Values that the specs don't allow belong in `onReply` and `onPush`, as `tampered`.** The mock validates each message
  just before the faults run, so its own mistakes are still caught, and again after them if what they return is an
  `Answer` or a `Send`.
- **A service can have several faults. They all run, in the order they were added**, each given what the one before it
  returned. An `Answer` or a `Send` goes on to the next fault. Anything else ends the chain, because there's no longer a
  message that the next fault can rely on. A delay from earlier in the chain still applies, so a slow scale that also
  sends `null` has the slow fault added first.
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
type ReplyOutcome<Reply> = Answer<Reply> | Broken | Status;
type PushOutcome<Push> = Send<Push> | Broken;
type Broken = Tampered | Raw | Disconnect | Silence;

interface Fault<R extends Route, C extends Channel> {
  onTick?(now: Millis): PushOutcome<Push<C>> | undefined;
  onReply?(reply: Reply<R>): ReplyOutcome<Reply<R>>;
  onPush?(push: Push<C>): PushOutcome<Push<C>>;
}
```

- **Each case is a type of its own.** TypeScript removes types before the code runs, so `type` is the tag that a Rust
  enum would keep for us. It's checked by the compiler: a misspelled one doesn't compile.
- **Requests and channels have an outcome type each**, so what only makes sense for one doesn't compile for the other: a
  channel has no `Status`, and a request can't have several `copies`.
- **`Send` or `Tampered`:** a fault can change a message and still return a `Send` (or an `Answer`), as long as it has
  the right type. `Tampered` is for anything else, so the compiler stops a fault from sending the wrong shape by
  accident.
- Faults use typed helpers, such as `send(push)`, `tampered(null)`, `disconnect()` and `status(503, body)`,
  instead of writing the tag.
- Code that handles an outcome covers every case, and ends with a `never` check, so that adding a case
  doesn't compile until it's handled everywhere.
- Times and weights have types of their own, so that seconds can't be passed as milliseconds.
- **A mistake in a fault or in the mock is thrown, not returned**, like a panic in Rust. The mock catches it and fails
  the test with it. It's never sent to Ritual.

## Done when

- Tests show at least one fault of each kind: a request, a stream, and bad data.
- Tests show a fault that changes a service's `state`, two faults on one service running in order, and `inTurn` and
  `atRandom`.
- A test shows that an error thrown inside a fault fails the test, and that Ritual never receives it.
- The same test run twice, with the same seed, gives the same result.
- Every deviation found so far is a `SpecDeviation`. Tests show them on by default, turned off, several on one message,
  and one whose result doesn't match its schema failing the test.
- The guide explains how to write a fault, and how to add a deviation.

## Spec deviations

Decaid doesn't always do what its specs say. The mock's services follow the spec exactly, and each difference is a
`SpecDeviation`, a fault that's on by default. So the mock matches real Decaid because of its faults, not in spite of
them.

```ts
class SensorReadingIsBare extends SpecDeviation<never, SensorChannel> {
  readonly report = unreported("Readings lack the spec's timestamp, id and values wrapper");
  // or, once it's posted: reported(1500)

  onPush(push: Push<SensorChannel>) {
    return deviates(push.message.values);
  }
}
```

- **Each one has a `report`**, or it doesn't compile. We report every deviation to Decaid, which then fixes either the
  spec or its behaviour. Nothing is posted without @zach's approval of the text.
- **Each one has a schema for what Decaid really sends**, and the mock checks the result against it. `tampered`
  messages aren't checked, so a mistake in our imitation would go unnoticed.
- **They run after a test's own faults, and all of them run**, each given what the one before it returned. If a test's
  fault ended the chain, they don't run.
- **A test can turn them off**, so Ritual can be tested against Decaid as it is and as specified, and is ready for
  either fix.
- **The tests against real Decaid ([R00025](R00025-s5-smoke-tests-against-real-decaid.md)) check each one**, and fail
  when it's gone, so that we know to delete it.
- Something that Decaid only does sometimes, such as dropping a connection, is an ordinary fault.

Found so far, in Decaid's source at v0.9.5:

- Times have no time zone.
- A sensor's list entry, details, live readings and command replies each have a different shape.
- Without a machine, its routes answer 500.
- A successful command answers `null`, or 202 with no body.
- `ws/v1/devices`, and an unknown scale's channel, can send `{"error": ...}`.
- The specs leave out some machine states, and misspell `cleaningGroup`.

The last four are from an audit. Check each against Decaid's source before reporting it.

## Links

- Requires: [R00015: Mock server core](R00015-2j-mock-server-core.md)

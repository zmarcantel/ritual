---
id: R00044
title: Spec deviations in the mock
kind: task
status: done
parent: R00014
labels: [mock, decaid]
assignees: [zach]
requires:
  - R0003C
  - R00043
started: 2026-12-24
finished: 2026-12-24
---

# R00044: Spec deviations in the mock

Decaid doesn't always do what its specs say. The mock's services follow the spec exactly, and each difference is a
`SpecDeviation` that's on by default. So the mock matches real Decaid because of its deviations, not in spite of them.
Reviewed by the Decaid and TypeScript experts, apart and then together.

## Design

A deviation is a plain object, in one of three kinds:

| Kind | When | What it holds |
| --- | --- | --- |
| `reshaped` | The service sends something valid, but Decaid's shape differs | A function and a schema, for each channel, or route and status |
| `localTimes` | Decaid sends the tablet's local time, without a zone | The routes and channels that do |
| `gap` | The spec has nothing valid to send | A function, a schema, and a status or whether the channel then closes |

```ts
const sensorReadingIsBare = reshaped({
  report: unreported("Readings lack the spec's id and values wrapper"),
  pushes: {
    "ws/v1/sensors/{id}/snapshot": {
      change: ({ timestamp, values }) => ({ timestamp, ...values }),
      schema: basketReading,
    },
  },
});
```

- **Each one has a `report`**, or it doesn't compile. We report every deviation to Decaid, which then fixes either the
  spec or its behaviour. Nothing is posted without @zach's approval of the text.
- **A service says when the spec has nothing for it to send**, by returning `unspecified(theGap, data)`, much like an
  `Err` with a value. The compiler checks that the gap covers that endpoint, and that the data fits. With the gap
  turned off, the test fails, because the spec doesn't cover what happened.
- **If only the body is missing from the spec**, the service sends the status without one, and a `reshaped` adds it.
- **The schema says what Decaid really sends.** The mock checks each message against it.
- **Every message goes the same way:** checked against the spec, the test's faults, checked again, the gap or the new
  shape, checked against its schema, local times, any tampering, sent.
- **Tampering damages what Decaid would really send.** Other faults that replace a message, such as a dropped connection,
  skip the deviations.
- Two deviations that reshape the same message are refused.
- **A test turns them off when it starts the mock**, by passing the deviation itself. So Ritual can be tested against Decaid
  as it is and as specified, and is ready for either fix.
- **A test for each one shows that it still differs from the spec.** When Decaid fixes the spec, that test fails, and
  says to delete it. The tests against real Decaid ([R00025](R00025-s5-smoke-tests-against-real-decaid.md)) do the same
  for its behaviour, where its simulated devices behave like real ones. The simulated basket sends an empty time.
- The tests run in a time zone that isn't UTC, or a mistake with local times wouldn't show.
- Something that Decaid only does sometimes, such as dropping a connection, is an ordinary fault.

## Scope

The sensors: the shapes of the list, details, readings and command replies; the body of an unknown sensor's 404; an
unknown sensor's channel, which sends an error and closes; a failed command's 500; and local times in the readings.

The others come with the services they belong to:

- **The machine** ([R00017](R00017-3l-simulated-machine.md)), **the scale** ([R00018](R00018-04-simulated-scale.md)), and
  those that no task simulates yet: devices, shots, settings, the grinder and logs.
- 15 commands on the machine, scale, grinder, devices and settings answer `null`, where the spec has no body.
- `ws/v1/devices` sends `{"error": ...}`, and stays open.
- A saved shot has three kinds of time: `timestamp` with an offset, `createdAt` in UTC, and measurements with no zone.
- `ws/v1/webview/logs` sends plain text, and `ws/v1/logs` local times.

A 202 with no body isn't a deviation: the spec says so.

## Done when

- The sensors' deviations are on by default. Tests show them off as well, two on one message, one with a fault, and one
  that's tampered with.
- A result that doesn't match its schema fails the test, and so does a gap that's turned off.
- Each deviation has a test that it still differs from the spec.
- The guide explains how to add one.

## Links

- Requires: [R0003C: Mock fault injection](R0003C-t1-mock-fault-injection.md),
  [R00043: Simulated basket sensor](R00043-0f-simulated-basket-sensor.md)

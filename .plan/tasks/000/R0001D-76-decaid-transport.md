---
id: R0001D
title: Decaid transport
kind: task
status: todo
parent: R0001B
labels: [station]
requires:
  - R00012
---

# R0001D: Decaid transport

A typed REST client and WebSocket subscriptions, with reconnects and errors handled in one place. This is
the only layer that knows the API exists.

## Done when

Tests against the mock show typed calls, a subscription surviving a reconnect, and errors surfaced
consistently.

## From the audits

- **When the machine disconnects, its channels stay open and go silent.** Decaid attaches them to the next machine. A
  closed channel means that Decaid itself is gone. Old readings would look live. The scale is different: its channel
  sends `{"status":"disconnected"}`. So we learn whether the machine is there from `ws/v1/devices`, and drop
  readings after 3 seconds without a new one. Check that limit on a real machine: idle readings can be 500 ms apart or more.
- **An installed skin isn't on the API's port.** Decaid serves each skin from a port of its own, 24800 or above, and the
  API is on 8080. An address like `/api/...` works in development, but would fail once installed. Suggested: the built
  skin uses the page's host with port 8080.
- **A successful answer can be `null`, or have no body at all** though it says it's JSON, as with a 202.

To settle with @zach.

- **A component test can't start the mock yet.** In Vitest's simulated browser, `ws` loads the version meant for browsers,
  which has no server: "WebSocketServer is not a constructor". Pointing `ws` at `node_modules/ws/wrapper.mjs` in
  `vite.config.ts` fixed it in a trial.

## Links

- Requires: [R00012: Generated API types](R00012-6t-generated-api-types.md)

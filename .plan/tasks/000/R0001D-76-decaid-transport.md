---
id: R0001D
title: Decaid transport
kind: task
status: todo
parent: R0001B
labels: [station]
requires: [R00012]
---

# R0001D: Decaid transport

A typed REST client and WebSocket subscriptions, with reconnects and errors handled in one place. This is
the only layer that knows the API exists.

## Done when

Tests against the mock show typed calls, a subscription surviving a reconnect, and errors surfaced
consistently.

## Links

- Requires: [R00012: Generated API types](R00012-6t-generated-api-types.md)

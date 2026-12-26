---
id: R0001B
title: Station model
kind: task
status: done
parent: R00001
labels: [station]
finished: 2026-12-25
---

# R0001B: Station model

The `Station` is the only thing the UI talks to: a machine, a scale, a grinder and sensors, each with
reactive getters (Solid signals) and async methods for commands. Nothing above it knows about REST or
WebSockets.

Layers: transport (REST and WebSocket, using the generated types), then the Station and its devices, then
the UI. Optional features are capability-gated: for example `machine.cupWarmer` is `undefined` on a
machine without one.

## Done when

Every child task is done, and the guide documents the Station's API with examples.

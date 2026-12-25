---
id: R00012
title: Generated API types
kind: task
status: done
parent: R0000F
labels: [decaid]
requires:
  - R00011
finished: 2026-12-23
---

# R00012: Generated API types

Generate TypeScript types from the OpenAPI (REST) and AsyncAPI (WebSocket) specs, for the API client and
the mock to share.

## Done when

The types are generated as part of sync, cover every route and channel, and a deliberately broken spec
causes a type error.

## Links

- Requires: [R00011: Decaid sync script](R00011-r3-decaid-sync-script.md)

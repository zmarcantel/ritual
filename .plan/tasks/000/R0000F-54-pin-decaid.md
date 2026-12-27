---
id: R0000F
title: Pin Decaid
kind: task
status: done
parent: R00001
labels: [decaid]
finished: 2026-12-26
---

# R0000F: Pin Decaid

Ritual is built and tested against one pinned Decaid release. The specs are downloaded for that release,
not copied into the repository, and turned into TypeScript types that the API client and the mock share.
A breaking change to the API then shows up as a compile error.

## Done when

Every child task is done.

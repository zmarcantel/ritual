---
id: R00010
title: Decaid lock file
kind: task
status: done
parent: R0000F
labels: [decaid]
started: 2026-12-23
finished: 2026-12-23
---

# R00010: Decaid lock file

`decaid.lock.json` pins one Decaid release: its tag, its commit, sha256 hashes of the REST and WebSocket
specs, and the Linux AppImage. It also holds `"track": "stable"`, which the nightly job reads (betas are a
one-line change later).

## Done when

The lock file pins the latest stable Decaid release, and its format is described in the developer guide.

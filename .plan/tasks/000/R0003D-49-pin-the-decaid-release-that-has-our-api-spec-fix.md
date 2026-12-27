---
id: R0003D
title: Pin the Decaid release that has our API spec fix
kind: task
status: todo
parent: R00007
labels: [decaid]
---

# R0003D: Pin the Decaid release that has our API spec fix

[decentespresso/decaid#1482](https://github.com/decentespresso/decaid/pull/1482) corrects the six mistakes in
`rest_v1.yml`. It was merged on 2026-12-23 as `370582e`, after v0.9.5 (the release we pin) and v0.9.6-beta.2.

Once a stable release has it, pin that release and delete `scripts/decaid/corrections.ts`. The sync fails
if a correction is no longer needed, so we can't forget.

## Done when

The pinned release has the fix, our corrections are deleted, and the guide's Decaid page no longer describes them.

## Notes

It waits for a stable Decaid release, and holds up nothing else (@zach, 2026-12-26). On that day the newest was 0.9.6-beta.2. It has to be
settled before v1.0.0, to know that Ritual can keep up with Decaid's releases after that. Do it sooner if the release is there.

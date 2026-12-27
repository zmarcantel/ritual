---
id: R00075
title: The tests on the simulated iPad use up the Mac's graphics memory
kind: task
status: todo
parent: R00006
labels: [testing]
---

# R00075: The tests on the simulated iPad use up the Mac's graphics memory

On macOS, running the end-to-end tests on the simulated iPad again and again made the window server crash twice on 2026-12-27, which logs out whoever uses the Mac. Until somebody logs in again, the simulated iPad and the old tablet can't be tested there.

## Scope

- Measure what's left behind by a picture, and by the recording that Playwright makes of each test in case it fails (`trace` in `test/e2e/playwright.config.ts`). The recording is the main suspect, but that isn't measured yet.
- Stop what leaks: no recorded pictures for the simulated iPad, or pictures only when a design changed.

## Done when

- Running all the tests again and again leaves no more graphics memory in use than running them once.
- The changes since then have passed on the simulated iPad and the old tablet.

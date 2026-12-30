---
id: R00075
title: The tests in WebKit, at an iPad's size, use up the Mac's graphics memory
kind: task
status: done
parent: R00006
labels: [testing]
finished: 2026-12-29
---

# R00075: The tests in WebKit, at an iPad's size, use up the Mac's graphics memory

On macOS, running the end-to-end tests in WebKit, at an iPad's size, again and again made the window server crash twice on 2026-12-27, which logs out whoever uses the Mac. Until somebody logs in again, these and the old tablet's can't be tested there.

## Scope

- Measure what's left behind by a picture, and by the recording that Playwright makes of each test in case it fails (`trace` in `test/e2e/playwright.config.ts`). The recording is the main suspect, but that isn't measured yet.
- Stop what leaks: no recorded pictures in WebKit, or pictures only when a design changed.

## Done when

- Running all the tests again and again leaves no more graphics memory in use than running them once.
- The changes since then have passed in WebKit and on the old tablet.

## Notes

**Found** (2026-12-29): it's a bug in macOS, which Playwright reported to Apple ([microsoft/playwright#43066](https://github.com/microsoft/playwright/issues/43066)). While the display is asleep, the window server keeps every picture that it takes of a window until a display wakes, also after the browser is closed. Playwright films WebKit that way, 25 times a second. All four crashes since 2026-12-27 were of this kind, at 38,000 to 44,000 pictures.

- Measured here with the display asleep: four tests without the film left 0 pictures behind, and two with it left 36. The pictures that a test itself saves are made in another way, and stay harmless.
- On a Mac, the tests in WebKit aren't filmed any more. Before each of them, `window-server.ts` counts the pictures, and over 10,000 it wakes the display for a moment. If that doesn't help, it stops the tests.

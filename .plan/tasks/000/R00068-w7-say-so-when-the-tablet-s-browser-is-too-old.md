---
id: R00068
title: Say so when the tablet's browser is too old
kind: task
status: done
parent: R00006
labels: [design]
finished: 2026-12-29
---

# R00068: Say so when the tablet's browser is too old

On a browser older than the oldest one that Ritual is built for (`scripts/oldest-browsers.ts`), show a message instead of a page that may be broken. On Android: "Please update Android System WebView in the Play Store." On an iPad, updating iPadOS is what updates the browser.

Android's browser is updated separately from Android itself, so this is something that people can do. A newer Android mostly isn't: it has to come from the tablet's maker.

The message has to work in the browsers it's for, so it can't depend on Ritual's own code or styles having loaded.

## Done when

- A browser that's too old shows the message, and what to do.
- Every browser that Ritual is built for never shows it, the oldest included.

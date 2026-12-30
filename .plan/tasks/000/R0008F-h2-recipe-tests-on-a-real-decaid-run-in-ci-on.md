---
id: R0008F
title: Recipe tests on a real Decaid run in CI on every push
kind: task
status: done
parent: R00005
started: 2026-12-29
finished: 2026-12-30
---

# R0008F: Recipe tests on a real Decaid run in CI on every push

The tests that Ritual and other skins agree about recipes run in CI on every push that changes the skin or these tests (@zach, 2026-12-29). The nightly tests on a real Decaid are too late for that: GitHub only runs them on `main`, so a branch wouldn't hear of a break until it's merged.

## Scope

- **A small suite of its own, on a real Decaid with DYE2 and without a browser.** Vitest runs Ritual's own recipe code against Decaid's API. It pulls no shots, because those take real time.
- **The Decaid is the pinned one**, with the DYE2 that comes with it. DYE2 updates itself, so the suite has to keep that from happening, or a failure could be somebody else's change.
- **A CI job on push**, with Decaid cached. Decaid is a desktop app, so it needs a virtual screen there.
- **Recipes that Streamline really saved**, kept as files, which Ritual has to read.

## Out of scope

- Whether Streamline shows and brews what Ritual wrote. Streamline is a web page, so that needs a browser: see the compatibility tests.

## Done when

- The job runs on a push to any branch, and fails if a recipe comes back different from what was written.
- How long it takes is written down here. If starting Decaid makes it too slow for every push, @zach decides what to do.

## Notes

Built on 2026-12-29: `npm run recipes`, and `.github/workflows/recipes.yml`. Everything together takes about 2 seconds on a Mac, with 1.2 of them for Decaid to start, so that's no reason to leave it out of any push. It pretends to have no internet, so that DYE2 can't update itself.

Not seen yet: the job on GitHub, which only runs once somebody pushes. There it's the DYE2 that comes with Decaid, 0.1.48, and the tests here ran with 0.1.55.

**Seen on GitHub** (2026-12-30), with Decaid 0.9.5 and DYE2 0.1.48: Decaid is ready in 2.6 seconds, the tests take 4, and the whole job 39. The first runs failed, because Decaid 0.9.5 for Linux looks for what runs its plugins in the wrong folder. `scripts/decaid/app.ts` tells it where that is.

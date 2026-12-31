---
id: R00039
title: Packaging and self-updating releases
kind: task
status: in-progress
parent: R000AD
labels: [infra]
started: 2026-12-29
---

# R00039: Packaging and self-updating releases

GitHub releases that Decaid can install from a URL and keep up to date.

## From the audits

How Decaid updates a skin depends on how it was installed:

- From a release's own URL, it only ever checks that same URL. One with a version in it never finds the next release.
- From GitHub, it follows the latest release, and compares the release's tag, not the version in the manifest.

Suggested: tell users to install from GitHub with only the repository's name, and publish one zip with each release.

## Notes

**Built** (2026-12-29): `release.yml` builds the skin and puts it in the release as `ritual.zip`, and a release is no longer a pre-release, because Decaid only looks at the latest one that isn't. The build's steps were run in a new clone. The workflow itself only runs on a pushed tag, so 0.6 is the first real try.

**Left for 0.6**: the README says how to install it from GitHub, and it's installed that way once in a real Decaid. The update to the next version can only be seen with the release after it.

**The README says how to install it from GitHub** (2026-12-29), with the words that Decaid 0.9.5's own menu has. Installing it that way once is still to do.

Built, and part of v0.6.0. What's left is a check that needs the release, a real machine or time, so it moved to v0.7.0 (@zach, 2026-12-30).

**Installed from GitHub** in Decaid on an iPad mini (@zach, 2026-12-30). Left: that it updates itself to the next release.

Moved to v0.8.0: the iPad mini gets v0.7.0 from GitHub, and then has to update itself to v0.8.0. Until now it had previews, which don't update (@zach, 2026-12-31).

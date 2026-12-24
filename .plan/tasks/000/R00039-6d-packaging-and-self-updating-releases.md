---
id: R00039
title: Packaging and self-updating releases
kind: task
status: todo
parent: R00006
labels: [infra]
---

# R00039: Packaging and self-updating releases

GitHub releases that Decaid can install from a URL and keep up to date.

## From the audits

How Decaid updates a skin depends on how it was installed:

- From a release's own URL, it only ever checks that same URL. One with a version in it never finds the next release.
- From GitHub, it follows the latest release, and compares the release's tag, not the version in the manifest.

Suggested: tell users to install from GitHub with only the repository's name, and publish one zip with each release.

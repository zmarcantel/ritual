---
id: R00013
title: Nightly Decaid update pull request
kind: task
status: in-progress
parent: R00007
labels: [decaid, ci]
requires:
  - R00011
  - R0000D
started: 2026-12-25
---

# R00013: Nightly Decaid update pull request

A scheduled GitHub Actions job checks for a newer Decaid release on the tracked channel. If there is one,
it updates the lock file on a fixed branch (`chore/decaid-update`) and force-pushes it, so there is only
ever one open pull request. The description summarizes the API differences (routes and schemas added,
removed and changed). If upstream goes back to matching the pin, the job closes the pull request.

The description also lists the deviations that have to be checked by hand for the new release, as
`npm run decaid:manual` prints them ([R00047](R00047-2y-deviations-that-only-a-real-device-can-check.md)). They don't make the pull request fail.

## Done when

The job has run on a schedule, opened a pull request for a newer release (or a simulated one), and
updated that same pull request on a later run.

## Notes

Built, and tested here against a git repository in a folder and a made-up `gh`. What's left is to see it run on GitHub, which
needs the workflow to be on `main` there, and the setting "Allow GitHub Actions to create and approve pull requests". Until
there's a newer stable release than v0.9.5, it finds nothing to do, so opening a pull request has to be tried with a lock
that pins an older release.

On 2026-12-26 it ran on GitHub, started by hand and on its schedule, and rightly found nothing to do. Still to be seen: that it opens a pull request, and updates that same one later.

It has to be in place before a public release, and blocks nothing until then (@zach, 2026-12-26). Decaid 0.9.6 should be the first time that it has something to do.

## Links

- Requires: [R00011: Decaid sync script](R00011-r3-decaid-sync-script.md),
  [R0000D: CI workflow](R0000D-g5-ci-workflow.md)

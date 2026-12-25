---
id: R00013
title: Nightly Decaid update pull request
kind: task
status: todo
parent: R0000F
labels: [decaid, ci]
requires:
  - R00011
  - R0000D
---

# R00013: Nightly Decaid update pull request

A scheduled GitHub Actions job checks for a newer Decaid release on the tracked channel. If there is one,
it updates the lock file on a fixed branch (`chore/decaid-update`) and force-pushes it, so there is only
ever one open pull request. The description summarises the API differences (routes and schemas added,
removed and changed). If upstream goes back to matching the pin, the job closes the pull request.

## Done when

The job has run on a schedule, opened a pull request for a newer release (or a simulated one), and
updated that same pull request on a later run.

## Links

- Requires: [R00011: Decaid sync script](R00011-r3-decaid-sync-script.md),
  [R0000D: CI workflow](R0000D-g5-ci-workflow.md)

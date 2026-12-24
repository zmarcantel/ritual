---
id: R0003B
title: Follow up on Decaid's API spec fix
kind: task
status: done
parent: R0000F
labels: [decaid]
finished: 2026-12-23
---

# R0003B: Follow up on Decaid's API spec fix

Decaid v0.9.5's `rest_v1.yml` isn't valid OpenAPI: it has six small structural mistakes, and `orval`, which
generates our types, refuses it. We reported them in
[decentespresso/decaid#1480](https://github.com/decentespresso/decaid/issues/1480), and fixed them in
[decentespresso/decaid#1482](https://github.com/decentespresso/decaid/pull/1482).

Until a release has the fix, our sync has to correct the same six mistakes itself.

- When the pull request was opened, it was waiting for a maintainer to approve its CI run, and to label the
  issue `ready-for-agent` or `ready-for-human`. Their contribution check fails without the label.
- Answer any review, and get it merged.

## Done when

The pull request is merged or closed. If a release with the fix is out, we pin it and delete our
corrections. If not, a task for that is in the plan.

## Notes

Merged on 2026-12-23, and the issue is closed. No release has it yet, so pinning one is a separate task.

---
id: R00048
title: What a machine's capabilities mean
kind: task
status: done
parent: R00014
labels: [mock, docs]
started: 2026-12-25
finished: 2026-12-25
---

# R00048: What a machine's capabilities mean

A capability is an extra that the machine itself has, rather than something Decaid does for it. Decaid's names
don't make that clear: a machine without `wakeSchedule` can still be woken on a schedule, by Decaid.

- The mock has a list for each model, typed from the spec, and says why one is empty.
- The guide explains what a capability is, and the Station's task says how to use one.
- The plan has a place for wake schedules, which work on every machine.

## Done when

The guide has the rule, and a capability that isn't in the spec doesn't compile in the mock.

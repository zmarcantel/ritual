---
id: R00011
title: Decaid sync script
kind: task
status: done
parent: R0000F
labels: [decaid]
requires:
  - R00010
  - R00009
started: 2026-12-23
finished: 2026-12-23
---

# R00011: Decaid sync script

`npm run decaid:sync` reads the lock file, downloads the pinned specs into `.decaid/` (gitignored), and
checks their hashes. It runs automatically before dev, test and build, and CI caches `.decaid/` keyed on
the lock file's hash.

## Done when

A fresh clone can build without running anything by hand, and a wrong hash fails loudly.

## Links

- Requires: [R00010: Decaid lock file](R00010-5s-decaid-lock-file.md),
  [R00009: Solid, Vite and TypeScript project](R00009-v6-solid-vite-and-typescript-project.md)

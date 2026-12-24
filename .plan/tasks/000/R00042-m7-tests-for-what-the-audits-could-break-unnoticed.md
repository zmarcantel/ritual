---
id: R00042
title: Tests for what the audits could break unnoticed
kind: task
status: done
parent: R00001
labels: [testing]
assignees: [zach]
started: 2026-12-24
finished: 2026-12-24
---

# R00042: Tests for what the audits could break unnoticed

An audit broke the code in 125 ways, and `npm run check` missed 65. The code is right today, but nothing would tell us
if that changed. The ones that matter:

- **The dev server's origin check**, which stops other websites controlling the machine. For `/api` and `/ws`: a foreign
  origin is refused, the dev page's own gets through, and `Origin` is removed on the way to Decaid.
- **The mock's errors:** an unknown channel, a channel that no service covers, a command that a service doesn't handle, and several mistakes
  reported together.
- **The mock's answers:** a status other than 200, `Content-Type`, the names in a path and the query that a service is
  given, every service moving on before any of them sends, and a wrong date being refused.
- **Generated types:** they're made again when either spec changes, or our corrections do.
- **Corrections:** each one says when it's no longer needed. Only the first is tested.
- **Build settings:** the guard against shipping the mock is plugged in, and the browser targets and relative paths are
  as they should be.
- **Versions:** `package.json` and `skin-manifest.json` agree. Today that's only found when zipping.
- **Which tests run:** `npm run test:long` fails if there are none, and `mock/*.test.tsx` isn't skipped.

Two checks would also catch mistakes in code that isn't written yet. To settle with @zach:

- Tests fail on the warnings that Solid's development build gives, such as a reading that will never update.
- Lint finds a command that nobody waits for. `no-floating-promises` is on, but does nothing without Oxlint's type-aware
  mode, which needs another package.

## Done when

Undoing each of these makes a test fail, tried in a copy.

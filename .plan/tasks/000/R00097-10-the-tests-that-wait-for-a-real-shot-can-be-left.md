---
id: R00097
title: The tests that wait for a real shot can be left out
kind: task
status: done
parent: R00005
finished: 2026-12-29
---

# R00097: The tests that wait for a real shot can be left out

The tests on a real Decaid took minutes, because its simulated machine is as slow as a real one. @zach wants the slow ones in a category that can be left out, so that CI is quick, and runs them once the others have passed.

## Done when

- `npm run real` leaves out the tests that wait for the machine, and `npm run real:long` runs only those.
- CI runs the quick ones on every push, and then the long ones if they passed.
- Any test can be run alone.

## Links

- guide/src/routes/testing.mdx

---
id: R00040
title: Tests don't depend on how fast the computer is
kind: task
status: done
parent: R00001
labels: [testing]
assignees: [zach]
started: 2026-12-24
finished: 2026-12-24
---

# R00040: Tests don't depend on how fast the computer is

CI and other people's computers differ wildly in speed, so a test never relies on the wall clock unless what it tests
is, by definition, real time. Raising a limit or a sleep isn't a fix. A test waits for the thing itself: an event, an
answer, or a clock that it moves.

These break that rule today:

| Where | What it does | Instead |
| --- | --- | --- |
| `mock/server.test.ts`, a request left waiting | Gives up after 50 ms, and assumes that the mock had the request by then. Failed in 6 of 1,200 rounds under load | Give up once the mock has it |
| The same test, and "time stops when the mock does" | Sleeps 20 ms to show that nothing happened. On a slow computer it passes without showing anything | Control the time that `run` and the late answer use, and check once it has moved |
| `vi.waitFor`, in three places in that file | Polls for up to a second | Wait for the event |
| `mock/speed.test.ts`, the short test | Measures that a run took over 250 ms | Fake the time that `run` reads |
| `mock/speed.test.ts`, the long test | Fails if the fast run isn't 10 times as quick as the real one, which a busy computer can miss | Drop that check. Real time is the point of the rest |
| `close()` in `mock/server.ts` | Fails the test if a listener doesn't answer within 5 seconds | No limit of its own. The test runner already stops a test that hangs |
| Vitest's own limit of 5 seconds | Two tests in `scripts/decaid/generate.test.ts` do real work, and pass it on a busy computer. The one that was stopped carries on, and can break the next | One generous limit for every test, there only to stop a hang, and a directory for each test that nothing else uses |

## To settle with @zach

- Whether lint should refuse `setTimeout`, `AbortSignal.timeout` and `performance.now` in tests, so that an exception has
  to give its reason.

## Done when

- Nothing in the table is left, and the only test that uses real time is the `long` one.
- The tests pass many times in a row on a computer that's kept busy.
- `CONTRIBUTING.md` and the guide's testing page state the rule. `CONTRIBUTING.md` no longer suggests a long limit as the
  way out.

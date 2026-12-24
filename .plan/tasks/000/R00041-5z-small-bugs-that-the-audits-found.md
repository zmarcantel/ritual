---
id: R00041
title: Small bugs that the audits found
kind: task
status: done
parent: R00001
labels: [mock, docs]
assignees: [zach]
started: 2026-12-24
finished: 2026-12-24
---

# R00041: Small bugs that the audits found

- **A client that hangs up halfway through sending a request counts as two mistakes** in the mock. It should count as
  none: hanging up isn't a mistake.
- **The mock lets a channel's wrong query through**, such as `ws/v1/display?nonsense=1`. The guide says that it's
  refused, as it is for a request.
- **The guide's Solid page is wrong about errors.** It says that any uncaught error during an update stops the page, and
  that `<Errored>` catches it. According to the audit, an error in an effect's first function is only logged, and
  `<Errored>` doesn't catch it, or one in an event handler. Try it before correcting the page.
- **The guide says that lint catches lost reactivity.** It does for props, but not for something taken out of the Station,
  such as `const { pressure } = station.machine`. The checks page also says that `no-accessor-as-prop` catches any signal
  passed without calling it, but it only does on HTML elements.

## Done when

Each bug in the mock has a test that fails without its fix, and the guide says what really happens.

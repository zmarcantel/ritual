# Plan

This directory is Ritual's plan: what is being built, in what order, and why. Each task, milestone, and decision is
one file in [`tasks/`](tasks/), in the format of [hark](https://github.com/zmarcantel/hark). This page is the reasoning that connects them. It isn't a list of
every item, because hark prints that, worked out from the files:

```
hark list         # milestones in order, each with its items
hark next         # what can start now, and which decisions are owed
hark show R00001  # one item, what it requires, and what it blocks
hark check        # validate after editing
```

To set up hark, and its git hooks in your clone so that commit trailers such as `Fixes: R00012` move the plan:

```
cargo install --locked hark-tasks   # or: uv tool install hark-tasks
hark hooks install
```

## The order, and why

Ritual is released in small steps, one milestone per version. Each milestone requires the one before it.

1. **[v0.1.0, Foundations](tasks/000/R00001-6i-release-v0-1-0-foundations.md)** comes first because
   everything else stands on it: the pinned Decaid API, a mock Decaid that covers the whole API, and the
   `Station`, the model the UI uses so it never deals with the API itself. It has no real skin, only a
   debug screen, so the foundations are proven end to end before any design work begins.
   It isn't released on its own, but goes out with v0.2.0.
2. **[v0.2.0, The look](tasks/000/R00002-50-release-v0-2-0-the-look.md)** builds Ritual's own visual
   language against a fake Station, so no machine is needed for it.
3. **[v0.3.0, First ritual](tasks/000/R00003-1h-release-v0-3-0-first-ritual.md)** is the first guided
   drink, an espresso, and is where grind settings get defined.
4. **[v0.4.0, Milk and water](tasks/000/R00004-t9-release-v0-4-0-milk-and-water.md)** adds steam, milk
   drinks, the thermometer and cup warming.
5. **[v0.5.0, Memory](tasks/000/R00005-h6-release-v0-5-0-memory.md)** makes drinks repeatable: saved
   recipes, coffees, history and ratings.
6. **[v0.6.0, At home in Decaid](tasks/000/R00006-0z-release-v0-6-0-at-home-in-decaid.md)** makes Ritual a
   good everyday skin, and packages it for release.
7. **[v1.0.0](tasks/000/R00007-k0-release-v1-0-0.md)** is polish from daily use. Companion views, for
   phones and tablets held upright, come after it. They're on other devices than Decaid, so they need one thing more:
   noticing that a connection has died without being closed, as when Wi-Fi drops. On Decaid's own tablet that can't
   happen.

## How detailed the plan is

Only the next release is broken down in detail. Later milestones hold their goal and the work that is
obviously needed; the rest is added as earlier releases teach us what is right. Their tasks show as ready
in `hark next` because nothing *requires* them to wait, but work on them should start only once the
release before is done.

## Open decisions

- [What should Ritual's visual identity be?](tasks/000/R00026-0a-what-should-ritual-s-visual-identity-be.md)
  The v0.2.0 design work waits on it.
- [How should grind settings be defined?](tasks/000/R0002C-03-how-should-grind-settings-be-defined.md)
  The espresso flow in v0.3.0 waits on it.

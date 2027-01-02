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
   It wasn't released on its own, but went out with v0.2.0.
2. **[v0.2.0, The look](tasks/000/R00002-50-release-v0-2-0-the-look.md)** builds Ritual's own visual
   language against a fake Station, so no machine is needed for it.
3. **[v0.3.0, First ritual](tasks/000/R00003-1h-release-v0-3-0-first-ritual.md)** is the first guided
   drink, an espresso, and is where grind settings get defined.
4. **[v0.4.0, Milk and water](tasks/000/R00004-t9-release-v0-4-0-milk-and-water.md)** adds steam, milk
   drinks and hot water. What only a Bengle has, such as cup warming, belongs to no milestone, so that no release waits
   for one.
5. **[v0.5.0, Memory](tasks/000/R00005-h6-release-v0-5-0-memory.md)** makes drinks repeatable:
   coffees with their own values in each drink, styles, drinks of one's own, history and ratings. There are no recipes
   saved for one coffee, because a drink fits any coffee. Favorites are shared with other skins as recipes, so that
   nobody is locked in.
6. **[v0.6.0, At home in Decaid](tasks/000/R00006-0z-release-v0-6-0-at-home-in-decaid.md)** makes Ritual a
   good everyday skin, and packages it for release.
7. **[v0.7.0, Proven at home](tasks/000/R000A6-q7-release-v0-7-0-proven-at-home.md)** is what only a real machine can show, and what
   turned out to be wrong there. That it updates itself is seen with v0.8.0.
8. **[v0.8.0](tasks/000/R000AD-8n-release-v0-8-0.md)** has more to see and less to type: widgets on the screensaver, exact values on a
   shot's chart, totals over time, and scanning a bag of beans.
9. **[v0.9.0](tasks/000/R000B3-c9-release-v0-9-0.md)** finds things again: a search for coffees, for earlier drinks, and for everything. It also asks for less: the scale zeroes itself when that's safe, and knows pitchers and mugs by their weight. Somebody can export their data, and hears in time that a coffee is running out. It comes before the polish because it adds screens.
10. **[v1.0.0](tasks/000/R00007-k0-release-v1-0-0.md)** is polish from daily use. Companion views, for
   phones and tablets held upright, come after it. They're on other devices than Decaid, so they need one thing more:
   noticing that a connection has died without being closed, as when Wi-Fi drops. On Decaid's own tablet that can't
   happen.

## How detailed the plan is

Only the next release is broken down in detail. Later milestones hold their goal and the work that is
obviously needed; the rest is added as earlier releases teach us what is right. Their tasks show as ready
in `hark next` because nothing *requires* them to wait, but work on them should start only once the
release before is done.

## Open decisions

None at the moment. `hark next` lists them when there are some.

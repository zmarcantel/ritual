# Contributing to Ritual

Thanks for helping. This covers how the work is planned, what a change needs before it's committed, how commit
messages are written, and how releases are made. How the code is laid out, and the commands that build and test it,
are in the [developer guide](guide/src/routes/develop.mdx). The [README](README.md) says what Ritual is.

## The plan

What's being worked on, and what comes next, is in [.plan](.plan/README.md): Ritual's plan, kept in the repository,
one file per task, milestone, and decision. Its README says how to install the tool that reads it, how to see what can
start now, and how to install the git hooks that let commits move the plan. Change the plan with that tool's commands
rather than by hand.

Something you'd like to work on that isn't in the plan can be added to it, in its own commit or with the work.

## Before you commit

- `npm run check` passes: types, lint, formatting, and every test but the long ones, which
  `npm run test:long` runs. The [developer guide](guide/src/routes/testing.mdx) says when the others are worth it.
- A fix comes with a test that fails without it.
- The developer guide is updated in the same commit as the code it describes. A change isn't done until the guide
  covers it.
- No `any`, `@ts-ignore`, or disabled lint rule outside tests without a reason that's been agreed.
- Code above the Station never calls Decaid's API itself: screens and components go through the Station.
- A test never relies on real time, unless real time is what it tests: other computers, and CI above all, can be far
  slower than yours. Wait for the event itself, or on a simulated clock that the test moves. A longer sleep or limit
  isn't a fix.
- Generated files (the API types, `.decaid/`) aren't edited or committed. Change the lock file and sync again.

## Commit messages

```text
<verb>[/<category>]: <one line summary>

<long description>

<trailers>
```

The verb says what the commit does, and the category, if there is one, what it does it to: `add/test`,
`remove/task`, `edit/ui`. A commit that's all over the place has no category.

### The verb

Preferably one of these:

| Verb       | For                                                            |
| ---------- | -------------------------------------------------------------- |
| `add`      | something that wasn't there                                    |
| `edit`     | something that was, done differently on purpose                |
| `update`   | something that fell behind, such as a dependency or a page     |
| `fix`      | a fault: it did what it shouldn't, or didn't do what it should |
| `remove`   | something that's no longer there                               |
| `refactor` | the code, with no change in what it does                       |
| `release`  | a version: setting it, and closing its milestone               |

### The category

What the commit is mostly about, if it's one thing. These are the usual ones, and a screen or a feature is fine too, such as `drinks` or
`settings`:

| Category  | For                                                                        |
| --------- | -------------------------------------------------------------------------- |
| `ui`      | screens, components, styles, and the design tokens                         |
| `station` | the Station, its devices, and the transport beneath them                   |
| `mock`    | the mock Decaid: its stubs, simulated devices, scenarios, and fixtures     |
| `decaid`  | the Decaid lock file, the sync script, and the generated types             |
| `build`   | Vite, TypeScript, lint and format settings, and packaging the skin         |
| `docs`    | the developer guide, the README, guides like this one, and comments        |
| `test`    | tests, and nothing else                                                    |
| `task`    | items in the plan, and nothing else                                        |
| `ci`      | GitHub's workflows, and the scripts they run                               |
| `deps`    | dependencies                                                               |

A commit that changes the plan along with other work is categorized by the work: its trailers say what it did to the
plan.

### The summary

What the verb was done to, lowercase, with no full stop: `add/mock: a scale that drops out mid-shot`, or
`fix/station: capabilities aren't read again after a reconnect`. Keep the whole first line to 72 characters.

### The description

Why the change was made, and anything a reviewer wouldn't see from the diff: what was tried, what it rules out, what
it leaves for later. Wrap it at 72 columns. A one-line change can leave it out.

### The trailers

What the commit does to the plan, one id or several:

| Trailer                    | Effect                                                                     |
| -------------------------- | -------------------------------------------------------------------------- |
| `Fixes: R00012`            | this commit did the work: the item is done                                 |
| `Closes: R00012`           | the same                                                                   |
| `Verified: R00012`         | earlier commits did the work, and it's been seen to hold: the item is done |
| `Verified: R00012 abc1234` | the same, naming the commit that was checked                               |
| `Starts: R00012`           | the item is in progress                                                    |
| `Refs: R00012`             | the commit has to do with it, and changes nothing                          |

With the plan's git hooks installed, each takes effect as you commit, in that commit.

### An example

```text
fix/station: capabilities aren't read again after a reconnect

The Station read the machine's capabilities once, when it first
connected. A Bengle that reconnected without its cup warmer still
offered the cup-warming step. They're read again on every connection
now, as Decaid's API asks.

Fixes: R00012
```

## Releases

Ritual is released in versions, each one a milestone in the plan named `Release: vX.Y.Z`. Before 1.0, a minor version
(`0.2.0`) is a milestone, and a patch version (`0.2.1`) is a fix to one.

A release's notes are the message of its tag, and in no file here. `git show v0.2.0` prints them, and they're what its page
on GitHub says.

1. Every item under the release's milestone is done or dropped, and the milestone's `Done when` test passes.
   Look for items that the plan has wrong, too: `hark list --where 'status:in-progress'` and what's open without a milestone. One that's
   already released is marked done, under the release it was in, and one that this release won't have moves to a later one.
2. `npm run decaid:manual` has nothing left to check by hand. CI fails a release commit if it does.
3. `npm run release:version -- 0.2.0` sets the version. Commit that, closing the milestone:

   ```text
   release: v0.2.0

   Ritual's own look: tabbed navigation, dial controls, a theme, and a
   layout shell that is ready for phones.

   Fixes: R00002
   ```

4. Write the notes in a file outside the repository, starting from `hark since last-release`. They're for people who use
   Ritual: what they can do now, and what's fixed, under `##` headings. Leave out what changes nothing for them. The title is
   put in for you.
5. Once CI passes on that commit, `npm run release:tag -- notes.md` makes the tag. A tag made by hand loses its headings,
   since git takes a line that starts with `#` for a comment.
6. `git push origin v0.2.0` makes the release on GitHub, with the skin in it as `ritual.zip`. It stops if the tag isn't the
   version, or has no notes, and if any check or browser test fails.

**Everybody who installed Ritual from GitHub gets a release by itself**, because Decaid looks for the latest one and compares
its tag with the one it has. So never change a release's zip afterwards: nobody who has it would get the other one. Make
a new version instead.

## Pull requests

A pull request with one commit is rebased onto `main`; one with several is squashed into one, whose message follows
the form above. Nothing is merged with a merge commit.

## License

Ritual is under the [MIT License](LICENSE). What you contribute is under it too.

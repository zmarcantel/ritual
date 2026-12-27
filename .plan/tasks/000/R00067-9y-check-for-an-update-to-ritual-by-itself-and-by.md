---
id: R00067
title: Check for an update to Ritual, by itself and by hand
kind: task
status: todo
parent: R00007
labels: [infra]
requires:
  - R00039
---

# R00067: Check for an update to Ritual, by itself and by hand

Ritual says when there's a newer Ritual, and can get it: by itself now and then, and when someone presses a button. Updates come from Ritual's GitHub releases.

## What Decaid does already

Read in Decaid 0.9.5 and its source of December 14, 2026. Check it again before starting.

- While its setting for automatic update checks is on, as it is at first, Decaid looks for newer versions of every skin every 12 hours while it is open, and installs them. Nobody is asked, and nothing there tells an open skin. See `lib/src/services/update_check_service.dart`.
- `POST /api/v1/webui/skins/update` does the same at once, and says for each skin whether it was updated, was current, or failed. It does this for **every** skin, and it installs what it finds: there's no way to only look.
- `POST /api/v1/webui/skins/install/github-release` installs the latest release of one repository, and downloads nothing if that one is installed already.
- `GET /api/v1/webui/skins/{id}` gives the version that's installed now.
- A skin may call these from its own page. If the owner turned on "Require authorization for extension management" in Decaid, they need a token, and answer 401 without one.

## Suggested

- **By itself:** leave the installing to Decaid. Ritual compares the version that it was built as with the one that's installed. If they differ, a newer Ritual is waiting, and only the page has to be loaded again.
- **By hand:** a button that installs the latest release of Ritual only, so nobody's other skins change.
- Never load the page again by itself, and don't offer it while the machine is doing something: Stop has to stay within reach.
- If Decaid refuses, say that skins are updated in Decaid's own settings.

## To decide

- Where the button and the message go.
- Whether Ritual also asks GitHub what's new, to show it before updating. Without that, it never needs the internet itself.

## Done when

- Someone with an older Ritual is told that a newer one is there, and has it after one tap.
- Pressing the button says whether there was an update, there was none, or it failed, and why.
- Nothing is offered or loaded during a shot, steam, hot water or a flush.
- It's tested against the mock, and once against a real release in a real Decaid.

## Links

- Requires: [R00039: Packaging and self-updating releases](R00039-6d-packaging-and-self-updating-releases.md)

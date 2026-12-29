---
id: R00038
title: Decaid settings and skin switching
kind: task
status: todo
parent: R00006
---

# R00038: Decaid settings and skin switching

Link to Decaid's settings plugin with a working back button, and switch skins.

## Notes

**Embedding it was tried** (2026-12-29, @zach's idea), with Decaid 0.9.5: the settings plugin says that it's meant to be embedded, and Decaid allows its skins to do so. It loads and works in a frame inside Ritual's settings.

- Its "Back to Ritual" opens Ritual once more, inside the frame. Ritual can notice when the frame leaves the plugin's page, and close it instead.
- It's always light, and a long path makes it wider than the space beside the list of settings. The whole width fits better.
- It answers 404 when the plugin is off. Then Ritual has to say so.

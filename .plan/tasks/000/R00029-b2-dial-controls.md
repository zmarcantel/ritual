---
id: R00029
title: Dial controls
kind: task
status: done
parent: R00002
labels: [design]
requires:
  - R00026
finished: 2026-12-26
---

# R00029: Dial controls

Dial controls for values such as dose, yield and temperature.

## Notes

- An old WebView can deliver a tap 300 ms late, on whatever is there by then. Everything that can be touched needs
  `touch-action: manipulation`, not only `button`.

## Links

- Requires: [R00026: What should Ritual's visual identity be?](R00026-0a-what-should-ritual-s-visual-identity-be.md)

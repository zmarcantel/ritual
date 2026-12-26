---
id: R00030
title: Steam, hot water and flush
kind: task
status: todo
parent: R00004
requires:
  - R0003E
---

# R00030: Steam, hot water and flush

Steps for steaming, hot water and flushing.

## Notes

- **A steam target below 135 °C turns steam off** in Decaid (`de1_controller.dart`), without saying so. Ritual shouldn't offer
  less, and should have a separate way to turn it off.
- After steam stops, the machine can stay in `pouringDone` for many seconds. The timer stops when the steam does. To be checked on
  @zach's DE1.

## Links

- Requires: [R0003E: The next thing to do](R0003E-2t-the-next-thing-to-do.md)

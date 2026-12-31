---
id: R0007A
title: Scan a bag of beans
kind: task
status: todo
parent: R000AD
---

# R0007A: Scan a bag of beans

Fill in a coffee from a photo of its bag, read by an AI that somebody logs in to. An idea of @zach, not decided or designed.

## Scope

- Which AI, how somebody logs in, and where the login is kept, since Ritual's files are public and it has no server.
- What's read from a bag: the roaster, the name, the roast date and so on.

## Done when

It's designed, and a photo of a bag fills in a coffee that somebody can still correct.

## Notes

What was found on 2026-12-31. Nothing here is decided, and nothing was tried on a real tablet yet.

**Reading the bag works on the tablet itself**, without a key or a server. Tried on six public photos, in the iPad's kind of browser on a Mac:

- PaddleOCR's tiny model (13MB) reads a photo in under half a second there and gets most of it. The small one (33MB) is clearly better on pale or curly letters. Both miss words that are curved or sideways. Tesseract is no good for bags.
- Decaid lets an installed skin use the live camera, after asking. It doesn't work from another address, such as a preview in a browser.
- Simple rules find the country, process, variety, altitude, weight and a roast date. Which line is the roaster and which the coffee stays unclear, so somebody taps it.
- 13MB is far more than all of Ritual, so it can't just be in the zip. It would be fetched the first time, or be a second zip.

**Filling in from the roaster and the name:**

- Visualizer has a public catalog of coffees with origin, process, variety and notes, without a key. By hand, 6 of 12 coffees that are on sale now were in it, and 4 of those agreed with the shop. The data belongs to Loffee Labs, whose terms want written permission, so they'd have to be asked first.
- Many roasters' shops can be read too (10 of 12), but every one is written differently.
- An AI with somebody's own key costs between a tenth of a cent and 4 cents for each bag, and 2 to 14 cents if it also searches the web. The key could be in a small Decaid plugin, which never gives it back. Anybody on the same network could still use it up.

**Whatever fills something in**, each value says whether it's from the bag or the web, what isn't known stays empty, and somebody sees it before it's saved.

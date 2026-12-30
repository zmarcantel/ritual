---
id: R00078
title: Screensaver pictures from a link, and some that come with Ritual
kind: task
status: in-progress
labels: [design]
started: 2026-12-28
---

# R00078: Screensaver pictures from a link, and some that come with Ritual

Besides somebody's own photos, the screensaver can show what's at a link, and has pictures before anybody has added one. Proposed by @zach, with pictures from Unsplash.

## Scope

- A link that gives a picture, perhaps another one each time.
- Pictures that come with Ritual.
- What's shown when the link doesn't answer.

## Out of scope

- Pages with albums, such as those of Google Photos or iCloud. They're pages and not pictures.

## Done when

- Against the mock, a link's pictures are shown, and without an answer something else is.
- The pictures that come with Ritual are there without a network.

## Notes

**What Unsplash allows** (read 2026-12-27):

- Its API needs a key that has to stay confidential, and people may not be asked to get their own. Ritual's files are public, so that would take a server of ours in between. Every picture also has to name the photographer, and wallpaper apps are ruled out.
- Its plain license lets photos be downloaded and passed on for free, without naming anybody. Selling them unchanged isn't allowed, nor collecting them to compete with Unsplash.
- picsum.photos gives another Unsplash photo each time, without a key. It states no terms or limits.

Open: whether "from Unsplash" means chosen photos that come with Ritual, or new ones over the network.

**Other sources** (looked at 2026-12-27):

- The Metropolitan Museum of Art has a collection of paintings and prints in the public domain. Its API needs no key and answers a browser. Whether its picture files can be shown from a tablet too still has to be tried.
- Pexels rules out wallpaper apps, as Unsplash does. Wikimedia Commons mostly asks for the author and the license to be named, for each picture.

**Drawn by Ritual** (idea of @zach): slow geometric patterns, drawn on the tablet itself, perhaps from the last shot's chart. They need no network, no license and nearly no space.

**Made by an AI** (idea of @zach): with the login that scanning a bag of beans would use. That login isn't designed yet.

**Tried 2026-12-27:** the museum's picture files can be read by a browser. Four originals were 2.4 to 8.3MB and about 4000px wide, which is what a tablet's camera makes, so what makes photos smaller can do it. One each minute would be some GB in a night, though. So a few are kept and shown in turn, and new ones come seldom. The same goes for a link, if its site lets a page read the picture. If not, it can only be shown while there's a network.

**Decided by @zach:** 10 pictures at a time from the museum, kept on the tablet and used for a while. That's 7 days, and can be set to less for those who don't mind the download. A link's pictures are made smaller and kept in the same way.

The museum's search also gives altarpieces and portraits, which don't fit the screen. Suggested, not decided: a list of chosen paintings that comes with Ritual.

**The design panel on the mockup** (not decided yet). All three: a tap on a painting shows its title and artist, with "Don't show again"; the small clock is hard to read on a bright picture; and a link needs "Try it" with a clear answer. Also: crop the scans' edges, put "Next picture every" beside the pictures, "Get new ones now", what's shown while it loads or has no network, and nothing is downloaded before somebody asks for it.

**Patterns can move** (@zach): slowly enough that it's calm, and over enough of the screen that nothing stays in one place. A trial of Ribbon and Ridges exists. How much of a tablet's power it takes isn't measured.

**Four moving patterns to choose from** (2026-12-27, @zach asked for them; none is chosen yet): Silk, one twisting sheet between a shot's pressure and an older one's flow; Breath, all of the last 40 shots in a ribbon that opens and closes; Steam, a ribbon with vapor above it; and Swell, several ribbons in depth. They're drawn on a plain canvas, 16 times a second, and stay dark and moving enough not to burn in. Nearly all of the time goes into drawing the lines, so Rust wouldn't make it faster. WebGL would. The trials are in `build/patterns/lab`, which isn't in git.

**Silk and Breath are the two patterns to go on with** (2026-12-27, @zach likes both). Trial WebGL versions of them exist, which also smooth out the corners in Silk. Whether WebGL is worth it is still open: on a fast Mac both ways take about 1ms a frame, so it has to be measured on a tablet.

**The settings in sections** (2026-12-27, @zach's idea, mocked up and not settled): the source of the picture (patterns, paintings, own photos, a link) with its own options, then what changes any picture (such as black and white), then widgets, which begins with the clock. An option that a source can't use has to say so.

**Drawn on a plain canvas, not with WebGL** (2026-12-27, @zach agreed). On @zach's iPhone both take about 2ms a frame, of the 62ms there is. Decaid's web view on Android has graphics acceleration on, but the browser may still turn it off for a tablet's graphics chip. Without it, a frame took 44–59ms on a Mac slowed six times, which only just fits. Still to measure on real tablets: the iPad mini, and at least one inexpensive Android tablet.

**Built** (2026-12-28): Paintings and Link on the Screensaver page. The museum's old search was retired in October 2026, so Ritual has its own list of 20 chosen landscapes with the addresses of their pictures, and uses no API. All are by American painters of the 19th century, because the museum's site stopped answering before others could be looked up. Ten are shown at a time, for 1, 3 or 7 days. A tap shows the title and artist, and one can be hidden in the settings. A link is only kept once it works, and the settings say why if it does not.

Not built: pictures that are there without ever having had a network, and showing a link's pictures live when its site does not let them be kept.

Moved out of v0.6.0, to be done some time after it (@zach, 2026-12-30).

## Links

- https://help.unsplash.com/en/articles/2511245-unsplash-api-guidelines
- https://unsplash.com/license
- https://picsum.photos

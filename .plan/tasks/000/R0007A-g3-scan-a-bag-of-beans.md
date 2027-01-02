---
id: R0007A
title: Scan a bag of beans
kind: task
status: done
parent: R000AD
started: 2026-12-31
finished: 2027-01-01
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

How much a reader on the tablet can take (PP-OCRv6, nine public photos, 35 facts a person can read on them, one upright pass; most photos were only about 768×1024, so blur weighs more than on a tablet's own photo):

- Small (33MB): 30 of 35 on the clean photos, 29 tilted by 25°, 27 with 1px of blur, 19 with 2px, 10 with 8px of motion, 16 dim and grainy. Tilted, moved, slightly blurred and darker at once: 13.
- Tiny (13MB): 25 clean, 25 tilted by 25°, 22 with 1px of blur, 6 with 2px, 4 with 8px of motion, 8 dim and grainy. All at once: 8.
- Tilt hardly matters; blur, motion and poor light do. Curved words aren't read. Sideways ones need turned passes, which take about three times as long.

Tapping isn't needed for country, process, variety, altitude, weight and date. Roaster and coffee name can only be guessed, so they need a check.

With the person's own key: Gemini's Flash models read pictures for free, but the current ones search only on the paid tier, and what's sent for free is used by Google. OpenRouter has a few free models that read pictures; search costs extra. Claude and OpenAI have no free tier. Mistral's free mode has no API use. No model was tried yet: that needs a key.

Who can be logged in with, instead of a key (checked in the providers' own documents on 2026-12-31):

- Claude: only with a key. Anthropic doesn't let other apps offer a login with a Claude plan, or send requests with one. Max plans include $100 a month for the API, which a key can use.
- ChatGPT: yes, in preview, for open source apps that run locally. It's from a Plus or Pro plan's own allowance, and it can read pictures. The login has to come back to 127.0.0.1 on the same device, which nobody has tried in Decaid.
- Gemini: only with a key. Google's plans work in seven listed apps, and using them elsewhere can cost somebody that access.
- OpenRouter: a login that makes a key, paid from what somebody has bought there.

Most people don't know what a key is, so the user wants to be guided to one. A first drawing has: choosing an account in plain words, what will happen at Google, one tap to paste, and how to disconnect. Not decided yet. What each allows:

- ChatGPT: signing in is enough, there's no key.
- OpenRouter: signing in makes the key. Without a way back to the app it shows a code to copy instead.
- Google: somebody new gets a key as soon as they agree to the terms, and copies it. Somebody who already has a Google Cloud account makes it themselves.
- Claude: an account in the Console, at least $5 or the credit of a Max plan, and a key to make and copy. Anthropic's Linked billing lets an app's users approve paying for it, but it's in beta, needs a server of our own, and can't use a subscription or the credit that comes with one.

To try on the iPad: whether the login comes back from the browser while Decaid is in the background, and whether one tap can paste.

**Two ways to read a bag, each for Claude, ChatGPT and Google, and OpenRouter is left out** (@zach, 2026-12-31). Nobody should have to sign in on the tablet, or type a key there. The tablet shows a QR code, and the phone opens a small page of Ritual, which Decaid serves on the same Wi-Fi. Both ways are a copy and paste from the phone to the tablet:

- **With the AI app:** the page copies a question that asks for fixed fields, somebody adds the photo in the app, and pastes the answer into the page. No key.
- **With a key:** made once on the phone, and pasted into the page. After that Ritual reads the photo by itself. The key is encrypted with a secret from the QR code, as the page has no HTTPS.

What was found out:

- A page without HTTPS can copy with one tap (tried in WebKit on this Mac, not on an iPhone). It can't read the clipboard, so pasting is a tap into a field and then Paste.
- A normal web link opens the app if it's installed, and the website if not. A page can't tell which. By the sites' own lists for iPhones, `claude.ai/new`, `chatgpt.com/?q=` and `gemini.google.com/chat` open the app. Whether the question is filled in or sent at once has to be tried.
- Anybody who is 18 or older can make a key at Google, in the regions it supports. In the EEA, Switzerland and the UK an app may only use the paid tier.

**The way with the AI app works** (@zach, 2026-12-31, a real bag with Claude and a test preview that saves nothing): every field could be read, and none was wrong. ChatGPT and Gemini haven't been tried.

Agreed with @zach after it:

- **Groups for filters are worked out by Ritual** from the text, and aren't stored: five roast levels, and one or more processes for each coffee. The text stays as it was written.
- **A roaster or coffee that's like one that's already there is noticed** before saving. The bag said "Creature Coffee Co", and "Creature Coffee" was there. Somebody chooses: keep the old name, change it on the older coffees too, or add a new one.
- **Every field can be tapped to change it or fill it in.** The roast date is often on the bottom, so it isn't in the photo.

**Older names are kept in one list** (@zach, 2026-12-31): what each roaster was called before, and under each roaster what its coffees were. A past shot keeps the names that it was made with, so the totals, the insights and the list of shots look up there what those are now. The newest rename wins, so renaming something back can't make a circle. Capitals, accents and punctuation don't count.

Tried with 6,000 random series of renames, and with 208 real shots: after four renames in a row there were as many roasters as before.

Done: the list, and everything that counts, shows or searches shots goes by it. Correcting a coffee's name adds to it. The choices when a name is like one that's there are done for a coffee that's typed by hand, with the roasters suggested while typing.

Agreed with @zach about scanning (2026-12-31):

- **Add a coffee has a Scan bag button**, on the left of the buttons. With a key the camera opens, and Ritual reads the photo. Without one it's the QR code and the phone. Both end at "Is this right?".
- **The roast date opens a calendar in its place**, and isn't a page of its own. A tap on a day fills it in.
- To try on the iPad: whether the camera opens inside Decaid.

**Suggestions while typing** (@zach, 2026-12-31): Kobalte's floating list, with Ritual's own search behind it. Done for all text fields of Add and Edit coffee and the roast level of a bag, but not for the notes, which can be anything. The check after a scan uses the same fields.

**Scanning without a key is built** (2026-12-31): the Scan bag button, the code, the phone's page, "Is this right?", and the same steps on the tablet. Tested in browsers on four tablet sizes with a made-up answer. Still to do: the way with a key, and trying this one on the iPad with a real phone.

The producer, the altitude and whether it's decaf aren't asked for any more, though the trial did: Ritual doesn't show them anywhere, so nobody could check them before saving.

**The key is built** (2026-12-31): Connect an AI in the Scan bag sheet, for Claude, ChatGPT and Google. @zach chose to keep the key in Ritual's own storage on the tablet, encrypted if the browser can, and not in a Decaid plugin: a plugin has only 30 seconds for each request, and anybody on the network could use the key up through it. The phone hands it over with a one-time key exchange, whose public half is in the QR code.

Tested with made-up AIs in browsers on four tablet sizes, and with a fake live camera in Chrome. No real key was used yet, and no photo was sent anywhere. The answers to a wrong key are real ones, for all three.

To try on the iPad: whether the camera opens, whether the sheet says "locked" or "hidden", and one bag with a real key.

**The model is somebody's choice, and the key has a page in the settings** (@zach, 2026-12-31). The choices are kinds, not versions: Haiku, Sonnet or Opus; Luna or Sol; Flash or Pro. The cheapest is the default, and Ritual looks up the newest of its kind. The sheet says "Open link on tablet" and "Set up automatic scanning". A page in the settings connects an AI, changes its model and disconnects it, without scanning a bag.

**Tried on the iPad** (@zach, 2026-12-31): handing over a key works, and the key is "locked". The camera opened as a video and was the rear one, so no bag was read yet. Changed after it: the camera on the side of the display, the system's camera where Decaid's web view plays videos only in its own player, and a tab of its own for the page of the keys. To try again: the camera, and one bag with a real key.

**A bag was read on the iPad mini with a real key** (@zach, 2026-12-31), and it was mostly fine. The camera is the system's own, whose button is at the right, and there it was right above the tablet's camera: a hand on it is in the picture. A volume button took the photo instead. Ritual can't move that button.

**Ritual has a camera view of its own** (wished for by @zach, 2026-12-31): over the whole page, a tap anywhere takes the photo, and a white ring at the greatest brightness lights the bag. On an iPad, Ritual draws the picture itself, because videos don't play in the page there. That worked in a web view in the iPad simulator with a made-up camera, but hasn't been tried in Decaid on a real iPad.

**The camera view works on the iPad mini in Decaid** (@zach, 2026-12-31): the taps, the light, all of it. A ring of 20% on each side was too much, so it's 10%.

**The ring light can be set** under AI in the settings (wished for by @zach, 2026-12-31): its size, up to 25% on each side, and its brightness, with a small tablet that shows it and a button to try it with the camera.

**An idea that's open:** Ritual draws each bag in one simple style from what the AI says about its colors, its label and its lettering. Nine bags of Onyx, Perc and Airship were tried with Haiku, and @zach decides whether it's in 0.8.

**Bag pictures, part 1, is built** (approved by @zach, 2027-01-01). Ritual draws a bag from the shapes, colors and names that an AI says, and never as an image from an AI.

- **Off by default**, under Display. Both ways to scan have the same switch, so turning it on there turns it on everywhere.
- **No picture is an empty space** in a list, and nothing at all if no coffee has one.
- **With a key it's a second request** in the background, so "Is this right?" never waits. Without a key, the phone's question asks for both.
- The picture is kept with the coffee in Decaid, in `extras.ritual.look`.

Tested with made-up answers. Still to do: the "Bag picture" row in Edit coffee, a new photo without changing the details, and finding pictures for older bags online. To try with a real key on the iPad: one bag with the switch on.

**The question for the picture was tried in the words that Ritual sends**, with Haiku and four photos from shops (2026-12-31): all four could be drawn. It hasn't been tried with a real key in Ritual.

Agreed with @zach about the picture of a coffee that's there already: a tap on it on the coffee's page, "Add picture" where there's none, and a row in Edit all open one sheet, where it can be changed, photographed again, or found online with a key.

**Bag pictures, part 2, is built** (approved by @zach, 2027-01-01): a tap on the bag on the coffee's page, "Add picture" where there's none, and "Bag picture" in Edit all open one sheet. It changes the shape, the colors, the label and the illustration by hand, without an AI. New photo changes only the picture: with the tablet's camera if there's a key, and otherwise with the phone. Tested with made-up answers. Still to do: finding pictures for older bags online, after a test with a real key.

**The question for the picture alone was tried** with Haiku and two photos from shops (2027-01-01): both answers could be drawn. It hasn't been tried in somebody's own AI app.

**Pictures can be removed** (wished for by @zach, 2027-01-01): Remove below the picture in its sheet, and "Remove all" beside the switch under Display, which asks first. A coffee without a picture never shows a made-up bag. The plain one is only where editing starts.

Found on the real machine, and fixed here because 0.8 is next: carrying the scale from under the group to the counter made it wobble, and that was taken for milk. The Milk step skipped its question about the pitcher and counted from a scale that was never zeroed. It now waits until the scale has been still for 2 seconds after the cup is gone, and a wobble after that brings the question back. Still to be seen on the real scale.

**A new photo of a bag with a real key works** on the iPad mini (@zach, 2027-01-01).

**Finding a picture online is a "Web search" button** beside "New photo", only with an AI connected (@zach, 2027-01-01). Whether an AI gives addresses of photos at all is being tried in a preview first.

**Web search is built** (2027-01-01). @zach tried it in a preview on the iPad mini with a real key for Claude: it found the front of Airship's Black Apple at the roaster's own shop, and it worked as hoped, but a little slowly (14 seconds). Now it searches and opens less, doesn't ask the shop a second time, and only loads the photos that the AI chose. To try: how long it takes now. ChatGPT and Google haven't been asked for real.

**The web search asks the shops now** (2027-01-01). @zach tried the faster one: it was no faster, and found nothing for Proud Mary's Humbler, Greater Goods' Good Vibes and Equator's Eye of the Tiger. Those shops leave "https:" out of their photos' addresses, which Ritual then refused, and it no longer asked the shops themselves. Now the AI only finds the pages, and the shops say which photos they have. Tried from a computer, with another search than the one that Ritual uses: seven of eight coffees had the right bag first, those three among them. Perc's Juggernaut needs the AI to open the page. Not measured yet: how long it takes with a real key.

**The roaster's own shop comes first** (2027-01-01). Measured from a computer with a real key for Claude (Haiku) and 16 coffees: the right bag was first for all of them. 13 came from the roaster's own list of products, most in 2 to 3 seconds. The other three took 6 to 14 seconds: Airship's shop isn't on Shopify, Perc's didn't have the coffee, and the AI didn't know where Methodical's is. To try: the same on the iPad, once 0.8.0 is on it. ChatGPT and Google haven't been asked for real.

The user guide has a page on all of it, [Scan your coffee](../../../guide/src/routes/using/scan.mdx): the phone, the tablet's camera, connecting an AI, what it costs, whether the key is safe, and pictures of bags. The README lists it among what stands out. The developer guide needs no page of its own: the design guide's page on coffee says how it works and why.

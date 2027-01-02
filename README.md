<h1>
  <img alt="Ritual: a calmer way to make coffee" src="guide/public/film/banner.webp">
</h1>

<p align="center">
  <a href="https://github.com/zmarcantel/ritual/actions/workflows/ci.yml"><img alt="Code" src="https://img.shields.io/github/actions/workflow/status/zmarcantel/ritual/ci.yml?branch=main&label=Code"></a>
  <a href="https://github.com/zmarcantel/ritual/actions/workflows/e2e.yml"><img alt="Simulated Decaid" src="https://img.shields.io/github/actions/workflow/status/zmarcantel/ritual/e2e.yml?branch=main&label=Simulated%20Decaid"></a>
  <a href="https://github.com/zmarcantel/ritual/actions/workflows/real-decaid.yml"><img alt="Real Decaid" src="https://img.shields.io/github/actions/workflow/status/zmarcantel/ritual/real-decaid.yml?branch=main&label=Real%20Decaid"></a>
  <br>
  <a href="https://github.com/zmarcantel/ritual/releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/zmarcantel/ritual?label=release"></a>
  <a href="https://zmarcantel.github.io/ritual/"><img alt="User guide" src="https://img.shields.io/badge/guide-user-6b4023"></a>
  <a href="https://zmarcantel.github.io/ritual/develop"><img alt="Developer guide" src="https://img.shields.io/badge/guide-developer-6b4023"></a>
</p>

> [!WARNING]
> **Ritual is pre-release software.** It's used every day on a real machine and should be safe, but expect a bug here and there. Keep an eye on the machine while it's pouring or steaming.
>
> Found something wrong? **[Please report it](https://github.com/zmarcantel/ritual/issues/new)**: what you did, what happened, and the versions of Ritual and Decaid.

**A calmer way to make coffee on a [Decent Espresso](https://decentespresso.com) machine.** Pick a drink, and Ritual takes you through it: weigh,
grind, brew, steam. There's one thing to do next, and it's always in the same place.

<a href="https://zmarcantel.github.io/ritual/">
  <img width="100%" alt="A short film. Somebody picks a Flat White and a coffee on the tablet, weighs the beans, brews, weighs and steams the milk, and pours it. Ritual goes on to the next step by itself, and stops the shot at its weight" src="guide/public/film/flat-white.webp">
</a>

The screens are Ritual's own. **[The user guide](https://zmarcantel.github.io/ritual/)** shows each of them up close.

Ritual is a _skin_ for [Decaid](https://github.com/decentespresso/decaid), the app that connects a tablet to the machine. It takes the place of Decaid's own
screens. It's made for the DE1, a scale, and a tablet held sideways.

## Why Ritual

### It's easy to live with

- **Pick a drink, not a setting.** Or go straight to one job: brewing, steam, hot water, and cleaning each have a tab.
- **Nothing changes behind your back.** What you change is for this drink. Afterward you choose what to save, and where.
- **It doesn't lock you in.** Your coffees, shots, and favorite drinks are in Decaid, where other skins can use them.
- **It never makes up a number.** What can't be measured says "Unavailable", and an estimate says that it's one.
- **Mistakes are cheap.** There's Reset, Undo, and Start over, when you need them.

### It thinks ahead

- **It knows whether there's enough water for this drink**, and says so before you grind. It learns what your drinks take, on your machine.
- **Tea timers that wait for you.** Time several mugs at once, and see them from every tab. A finished one stays until you've seen it.
- **It says when the bag is running out**, before you weigh a dose that isn't there.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="guide/public/pictures/setup-water-light.webp">
  <img width="600" alt="Setting up a Flat White. The water is yellow at 7mm, and where the next step would be, it says: Add water. Not enough for this Flat White" src="guide/public/pictures/setup-water-dark.webp">
</picture>

### It fits the drink you're making

- **The steam time fits the milk.** Pour what you like: it's weighed, and the time follows.
- **No pitcher weight to enter.** Put it on the scale empty, and one tap zeroes it.
- **Calibrate a milk once, with a thermometer**, and the time is right for any amount of it.
- **It notices habits.** If you keep stopping the steam early, it offers the shorter time. It never changes it by itself.
- **The leaf follows the mug.** Loose tea is weighed for the mug you picked.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="guide/public/pictures/milk-fitted-light.webp">
  <img width="600" alt="The Milk step. 190g of milk is 30g over, so the steam time went from 30s to 36s to fit it" src="guide/public/pictures/milk-fitted-dark.webp">
</picture>

### It helps you make better coffee

- **The last shot is behind this one**, faint, while it pours.
- **Last time's taste comes back as advice**: "Last one was sour. Finer, hotter, or more yield can help."
- **Every grinder keeps its own setting for every coffee**, and Ritual says when to turn it.

### It reads your coffee bags

- **Scan a bag instead of typing.** Claude, ChatGPT, or Gemini reads the roaster, the origin, the process, and the roast date. You check it, and save.
- **Use the AI app on your phone**, without an account or a key for Ritual. Scan a code on the tablet, and the coffee appears there.
- **Or hold the bag up to the tablet.** Connect an AI with your own key, and its camera does the rest. The key stays on your tablet, and is locked on its way from your phone.
- **Find a coffee by its bag.** Ritual draws each one, from your photo or from one that it finds on the web.

<a href="https://zmarcantel.github.io/ritual/using/scan">
  <img width="100%" alt="A short film. Two ways to scan a bag. With your own key for an AI, somebody holds it up to the tablet and taps the screen, and the coffee appears with all its details and a picture of the bag. Without a key, a phone scans a code on the tablet, sends a photo of the bag to an AI, and its answer is pasted in Ritual's page. The same coffee appears on the tablet" src="guide/public/film/scan.webp">
</a>

It's all optional. [How to scan your coffee](https://zmarcantel.github.io/ritual/using/scan).

## What it does today

Ritual is feature complete for everyday use, from the beans to the cup.

- **Drinks**
  - Make espressos, milk drinks, Americanos, long blacks, hot chocolate, and tea
  - Follow each drink step by step
  - Create styles like "Less Milk" or "Long Pull" that change the dose, ratio, temperature, milk, or water
  - Design your own drink templates, and apply styles on top
  - Rate and leave notes on each brew
  - Recreate your best ones
- **Coffee**
  - Set up just a bean, or associate bags to track the remaining amount
  - Save the dose, grind, yield, temperature, and profile for each coffee
  - Scan a bag to fill in its details
  - Sort and filter your coffees
  - Use one grinder or several: each coffee remembers its setting on every one
- **Milk and steam**
  - Measure the milk in the pitcher, and the steam time scales to match
  - Calibrate steam times by milk type
- **Tea and hot water**
  - Save your teas: temperature, leaf amount, and steeping time
  - Pick a mug size, or add your own
  - Time several mugs at once
- **The machine**
  - Brew, steam, pour hot water, or flush without making a whole drink
  - Follow guided cleanings
  - Get reminders when a cleaning is due
  - Know before you grind if the water will run out
  - Schedule wake-up times
- **The tablet**
  - Watch your own shots come alive: animated screensavers, generated live from your brew charts
  - Or choose paintings (from the Metropolitan Museum of Art) or your own photos as the screensaver
  - Add widgets to it: clock, water, cleaning, coffee, insights, and weather
  - Switch between a light and a dark look
  - Choose your units for weight, volume, temperature, and pressure
  - Look up your totals: shots, drinks, and coffee

## Install it

Decaid installs Ritual from GitHub and keeps it up to date.

1. In Decaid, open **Launcher → Skins**.
2. Tap the cogwheel, then **Install skin → GitHub Release**.
3. For the repository, type `zmarcantel/ritual`. Leave the asset name empty, and tap **Install**.
4. Choose Ritual in the list of skins.

The first time, Ritual asks for Decaid's tracking mode. You can go back to another skin in the same place.

**[The user guide](https://zmarcantel.github.io/ritual/)** goes on from there: your first espresso, milk drinks, and what to do when something's wrong.

## Build it yourself

You need [Node](https://nodejs.org) 22.22.2 or later, 24.15 or later, or 26 and up.

**On your tablet**, with a real machine:

```sh
npm install
npm run build   # makes build/ritual-v0.8.0.zip
```

In Decaid, install it as above, but with **Install skin → ZIP file**. A skin from a ZIP file doesn't update by itself.

**Without a machine**, on your computer:

```sh
npm install
npm run mock   # a pretend Decaid, with a machine and a scale

# In another terminal: Ritual, at http://localhost:5173
DECAID_URL=http://localhost:8090 npm run dev
```

Press Enter in the first terminal to tap the group head.

## Work on it

- **The [developer guide](https://zmarcantel.github.io/ritual/develop)** explains how Ritual works, and why.
- **The [design guide](https://zmarcantel.github.io/ritual/design)** shows every screen, and says why it looks like that.
- **[Contributing](CONTRIBUTING.md)** covers the plan, commits, and releases.

## License

[MIT](LICENSE). Ritual isn't made by Decent Espresso. The machine in the film is from
[the CAD model that Decent publishes](https://decentespresso.com/overview), and the bags are after those of Creature Coffee and Greater Goods.

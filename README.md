# Ritual

**A calmer way to make coffee on a [Decent Espresso](https://decentespresso.com) machine.** Pick a drink, and Ritual takes you through it: weigh,
grind, brew, steam. There's one thing to do next, and it's always in the same place.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="guide/public/pictures/brew-pouring-light.webp">
  <img alt="A Flat White being made: 17.4g of 36g in the cup after 18 seconds, with pressure, flow and weight on a chart, the last shot faint behind them, and a large Stop button" src="guide/public/pictures/brew-pouring-dark.webp">
</picture>

Ritual is a _skin_ for [Decaid](https://github.com/decentespresso/decaid), the app that connects a tablet to the machine. It takes the place of Decaid's own
screens. It's made for the DE1, a scale, and a tablet held sideways.

> [!IMPORTANT]
> **You can't make coffee with Ritual yet.** It's designed, and being built. The pictures are of a working prototype, and what follows is what Ritual will do.
> [See how far it is](#how-far-it-is), or [try the prototype](#try-the-prototype).

## Why Ritual

### It thinks ahead

- **It knows whether there's enough water for this drink**, and says so before you grind. It learns what your drinks take, on your machine.
- **Tea timers that wait for you.** Time several mugs at once, and see them from every tab. A finished one stays until you've seen it.
- **It says when the bag is running out**, before you weigh a dose that isn't there.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="guide/public/pictures/water-short-light.webp">
  <img width="600" alt="Setting up a Flat White. The water is yellow at 7mm, and where the next step would be, it says: Add water. Not enough for this Flat White" src="guide/public/pictures/water-short-dark.webp">
</picture>

### It fits the drink you're making

- **The steam time fits the milk.** Pour what you like: it's weighed, and the time follows.
- **It knows your pitcher** by its weight, and zeroes it for you.
- **Calibrate a milk once, with a thermometer**, and the time is right for any amount of it.
- **It notices habits.** If you keep stopping the steam early, it offers the shorter time. It never changes it by itself.
- **The leaf follows the mug.** Loose tea is weighed for the mug you picked.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="guide/public/pictures/milk-fitted-light.webp">
  <img width="600" alt="The Milk step. 150g of milk is 20g over, so the steam time went from 25s to 29s to fit it" src="guide/public/pictures/milk-fitted-dark.webp">
</picture>

### It helps you make better coffee

- **The last shot is behind this one**, faint, while it pours.
- **Last time's taste comes back as advice**: "Last one was sour. Finer, hotter or more yield can help."
- **Every grinder keeps its own setting for every coffee**, and Ritual says when to turn it.

### It's easy to live with

- **Pick a drink, not a setting.** Or go straight to one job: brewing, steam, hot water and cleaning each have a tab.
- **Guests can make their own.** One button adds a sentence of help to each step, and your settings stay yours.
- **It never makes up a number.** What can't be measured says "Unavailable", and an estimate says that it's one.
- **Mistakes are cheap.** There's Reset, Undo and Start over, when you need them.

## How far it is

Ritual can already follow the machine, scale, grinder and sensors live, and start and stop the machine. On a tablet it has its tabs, its top bar and Stop, in light and dark.
The tabs are still empty, apart from Drinks, which has a plain page of readings.

| Version | What it brings                                             |          |
| ------- | ---------------------------------------------------------- | -------- |
| 0.1     | The foundations: following and controlling the machine     | Done     |
| 0.2     | The look: tabs, dials, light and dark                      | Done     |
| 0.3     | The first drink: an espresso, from beans to cup            | Underway |
| 0.4     | Milk drinks and hot water                                  |          |
| 0.5     | Saved recipes, coffees and history                         |          |
| 0.6     | Everyday things, such as wake schedules, and installing it |          |
| 1.0     | Polish, from using it daily                                |          |

0.1 came out together with 0.2. [The plan](.plan/README.md) has the details, and the reasons.

## Try the prototype

It's one page, and needs no machine and nothing installed. Download this repository, and open `guide/public/prototype/index.html` in a browser. The rows of buttons
at the top pretend to be the machine and the scale: **Espresso** is a tap on the group head, and **Weigh the dose** puts beans on the scale.

## Work on it

You need [Node](https://nodejs.org) 22.22.2 or later, 24.15 or later, or 26 and up. A pretend Decaid comes with it, so you don't need a machine:

```sh
npm install
npm run mock   # a pretend Decaid, with a machine and a scale

# In another terminal: Ritual, at http://localhost:5173
DECAID_URL=http://localhost:8090 npm run dev
```

- **The [developer guide](guide/src/routes/index.mdx)** explains how Ritual works, how it should look, and why. It's best read as a site: `npm install --prefix guide`,
  then `npm run guide`.
- **[Contributing](CONTRIBUTING.md)** covers the plan, commits and releases.

## License

[MIT](LICENSE). Ritual isn't made by Decent Espresso.

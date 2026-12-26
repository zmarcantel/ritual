# Ritual

Making good coffee takes a handful of small steps, in the right order: weigh, grind, brew, steam. **Ritual walks you
through them, one drink at a time**, on the tablet of a [Decent Espresso](https://decentespresso.com) machine.

- **Pick a drink, not a setting.** Choose a flat white, and each step shows only what it needs.
- **Or go straight to one job.** Brewing, steam, hot water and cleaning each have a place of their own.
- **It watches the shot with you**, live, and stops it at the weight you asked for.

Ritual is a *skin* for [Decaid](https://github.com/decentespresso/decaid), the app that connects a tablet to the machine: it
takes the place of Decaid's own screens. It's made for the DE1, with a scale.

## Where it is

**You can't make coffee with it yet.** Everything above is where it's going. What's there is what the rest will stand on:

- it follows the machine, scale, grinder and sensors live, and can start and stop the machine
- a stand-in for Decaid, which can play a shot, a scale that drops out, or an empty tank, so no machine is needed to work on it
- tests against the real Decaid, with its simulated machine, every night

All you'd see today is a plain screen of readings.

| Version | What it brings                                            |
| ------- | --------------------------------------------------------- |
| 0.1     | The foundations: following and controlling the machine    |
| 0.2     | The look: tabs, dials, light and dark                     |
| 0.3     | The first drink: an espresso, from beans to cup           |
| 0.4     | Milk drinks and hot water                                 |
| 0.5     | Saved recipes, coffees and history                        |
| 0.6     | Everyday things, such as wake schedules, and installing it |
| 1.0     | Polish, from using it daily                               |

[The plan](.plan/README.md) has the details, and the reasons.

## Try it, or work on it

You need [Node](https://nodejs.org) 22.22.2 or later, 24.15 or later, or 26 and up. No machine, and no Decaid:

```sh
npm install
npm run mock   # a pretend Decaid, with a machine and a scale

# In another terminal: Ritual, at http://localhost:5173
DECAID_URL=http://localhost:8090 npm run dev
```

- The [developer guide](guide/src/routes/index.mdx) explains how Ritual works, and has every command. It's readable there, or
  as a site: `npm install --prefix guide`, then `npm run guide`.
- [Contributing](CONTRIBUTING.md) covers the plan, commits and releases.

## License

[MIT](LICENSE). Ritual isn't made by Decent Espresso.

# Ritual

Ritual guides you through making one drink on a [Decent Espresso](https://decentespresso.com) machine, step by step.

It's a skin for [Decaid](https://github.com/decentespresso/decaid), the app that connects a tablet to the machine. A
skin is a web page that Decaid shows full-screen, in place of its own screens.

**It isn't usable yet.** So far there's the project's setup, the code that follows and controls the machine and the scale, and part of a stand-in for
Decaid to test against. [The plan](.plan/README.md) says what comes next.

## Work on it

You need [Node](https://nodejs.org) 22.22.2 or later, 24.15 or later, or 26 and up.

```sh
npm install
npm run dev    # shows the skin at http://localhost:5173, with or without a Decaid
npm run check  # everything a commit has to pass
```

| Folder     | What's in it                                                       |
| ---------- | ------------------------------------------------------------------ |
| `src/`     | The skin itself                                                    |
| `test/`    | The mock Decaid in `test/mock/`, and browser tests in `test/e2e/` and `test/real/` |
| `scripts/` | What the `npm run` commands do                                     |
| `guide/`   | The developer guide                                                |
| `build/`   | Everything the commands make, such as the zip. Safe to delete      |
| `.plan/`   | What's being built, and why                                        |

- [Getting started](guide/src/routes/index.mdx) has every command, and how to connect to a Decaid.
- [How the project is laid out](guide/src/routes/layout.mdx) says what each file is for.
- [Contributing](CONTRIBUTING.md) covers the plan, commits and releases.

The first two are pages of the developer guide, in `guide/src/routes/`. They're readable as they are, or as a site:
`npm install --prefix guide`, then `npm run guide`.

## Words you'll meet

| Word    | What it is                                                                              |
| ------- | --------------------------------------------------------------------------------------- |
| DE1     | Decent's espresso machine                                                               |
| Bengle  | A newer machine of Decent's, with more features, such as a cup warmer                   |
| Decaid  | The app that talks to the machine, and serves the skin                                  |
| Skin    | A web page that's Decaid's screen. Ritual is one                                        |
| Station | The part of Ritual that will keep track of the machine and scale. It isn't written yet  |
| Mock    | A stand-in for Decaid, for tests                                                        |

## License

[MIT](LICENSE).

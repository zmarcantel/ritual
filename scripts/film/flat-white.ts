// A flat white, from the drink to the cup: what happens, and what it says below each part. The recording and the stage both go by these
// names.

import type { Captions, Chapters } from "./story.ts";

export const FLAT_WHITE = {
  hello: "Start with your drink",
  openDrinks: undefined,
  seeDrinks: undefined,
  pickDrink: undefined,
  drinkPicked: "The steps follow",
  openCoffees: "Pick your coffee…",
  seeCoffees: undefined,
  pickCoffee: undefined,
  coffeePicked: "…and its own settings come along",
  bagComes: "Weigh the beans",
  beansFall: undefined,
  beansWeighed: undefined,
  next: "On to the brew",
  bowlGoes: undefined,
  scaleToTray: "Scale and cup under the group",
  cupOnScale: undefined,
  ready: undefined,
  brew: "It stops at the right weight",
  brewed: "The shot is done",
  liftCup: "Lift the cup…",
  cupGone: "…and the milk page opens",
  scaleBack: "Move the scale, if you like",
  zero: undefined,
  zeroed: undefined,
  pitcherOnScale: "Put the pitcher on it…",
  asks: "…and Ritual asks if it’s empty",
  zeroPitcher: undefined,
  bottleComes: "Pour the milk",
  pour: undefined,
  poured: "Enough for this drink",
  liftPitcher: "Lift the pitcher…",
  pitcherLifted: "…and it’s time to steam",
  steam: "It says when to stop",
  purge: undefined,
  drink: "Pour, and enjoy",
} as const satisfies Captions<string>;
export type Scene = keyof typeof FLAT_WHITE;
/** The drink and its coffee, the beans, the shot, the milk, the steam, and the cup. */
export const FLAT_WHITE_CHAPTERS: Chapters<Scene> = ["hello", "bagComes", "next", "liftCup", "liftPitcher", "drink"];

/** How much there is of everything, in grams. */
export const AMOUNTS = { bowl: 62, beans: 17, cup: 290, shot: 36, pitcher: 312, milk: 163 } as const;

// Makes a flat white with the built skin, for the film.

import { grams, millis } from "../../test/mock/server/units.ts";
import type { Simulation } from "../../test/mock/simulate.ts";
import type { Drive } from "../design/drive.ts";
import { NOW } from "../design/tablet.ts";
import { FRIEND_BLEND, GOOD_VIBES } from "./coffees.ts";
import { AMOUNTS, type Scene } from "./flat-white.ts";
import type { Recorder } from "./recorder.ts";

/** What takes half a minute in a kitchen goes by this many times as fast. */
const FAST = 8;

const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(NOW - days * DAY_MS).toISOString();

/** Both coffees, each with settings of its own, and the first one chosen. */
export function begin({ coffees, scale, store, workflow }: Simulation): void {
  const add = (roaster: string, name: string, country: string, weightRemaining: number, look: unknown) => {
    const bean = coffees.service.add(
      { roaster, name, country },
      { weight: 300, weightRemaining, roastDate: daysAgo(10) },
    );
    bean.extras = { ritual: { version: 1, look } };
    return bean.id;
  };
  const usual = add("Greater Goods", "Good Vibes", "Brazil", 162, GOOD_VIBES);
  const other = add("Creature Coffee", "Friend Blend", "Guatemala", 274, FRIEND_BLEND);
  store.service.state.kept.ritual = {
    preferences: { bagPictures: true },
    shelf: {
      chosen: usual,
      usual,
      recipes: {
        [usual]: { dose: 18, targetYield: 36, temperature: 90 },
        [other]: { dose: AMOUNTS.beans, targetYield: AMOUNTS.shot, temperature: 94 },
      },
      grinds: { [usual]: { without: "2.4" }, [other]: { without: "1.9" } },
    },
  };
  Object.assign(workflow.service.state.current.context, {
    coffeeName: "Good Vibes",
    coffeeRoaster: "Greater Goods",
    targetDoseWeight: 18,
    targetYield: 36,
    grinderSetting: "2.4",
  });
  scale.service.state.reportsEvery = millis(100);
}

export async function makeFlatWhite(d: Drive, r: Recorder<Scene>): Promise<void> {
  const { service: scale } = d.decaid.scale;
  const { bowl, beans, cup, pitcher, milk } = AMOUNTS;
  const first = (name: string | RegExp) => d.button(name).first();

  // The bowl is on the scale already, and zeroed.
  for (let count = 0; count < 60; count++) await r.pass(100);
  scale.state.load = grams(bowl);
  scale.tare();
  for (let count = 0; count < 20; count++) await r.pass(100);

  await r.film("hello", 1.4);
  await r.tap("openDrinks", first(/^Drink: /));
  await r.film("seeDrinks", 0.7);
  await r.tap("pickDrink", first(/^Flat White(?! is a favorite)/));
  await r.film("drinkPicked", 1.9, { left: 300, top: 97, right: 870, bottom: 178 });
  await r.tap("openCoffees", first(/^Coffee: /));
  await r.film("seeCoffees", 1.1);
  await r.tap("pickCoffee", first(/^Friend Blend/));
  await r.film("coffeePicked", 2.6, { left: 464, top: 361, right: 948, bottom: 618 });

  await r.film("bagComes", 0.9);
  await r.weigh("beansFall", 3.2, bowl + beans);
  await r.film("beansWeighed", 1.5);
  await r.tap("next", first("Next: Brew"));
  await r.weigh("bowlGoes", 1, 0, 0, 0.4);
  await r.film("scaleToTray", 1.1);
  await r.weigh("cupOnScale", 1.4, cup, 0.6);
  await r.film("ready", 0.8);
  d.at("espresso");
  await r.filmUntil("brew", "Next: Milk", FAST);
  await r.film("brewed", 1.5);

  await r.weigh("liftCup", 1, 0, 0, 0.5);
  await r.film("cupGone", 1.8);
  await r.film("scaleBack", 1.3);
  await r.tap("zero", first("Zero"));
  await r.film("zeroed", 0.5);
  await r.weigh("pitcherOnScale", 1.7, pitcher, 0.55);
  await r.film("asks", 1.6);
  await r.tap("zeroPitcher", first("Yes, zero it"));
  await r.film("bottleComes", 1);
  await r.weigh("pour", 3.4, pitcher + milk);
  await r.film("poured", 1.4);
  await r.weigh("liftPitcher", 1, 0, 0, 0.5);
  await r.film("pitcherLifted", 2);
  d.at("steam");
  await r.filmUntil("steam", "On time", FAST);
  await r.film("steam", 0.4);
  d.at("steam");
  await r.filmUntil("purge", "Pour the milk into the cup", FAST);
  await r.film("drink", 3.4);
}

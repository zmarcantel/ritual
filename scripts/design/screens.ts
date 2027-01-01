import type { Locator, Page } from "@playwright/test";
import { LOOKS } from "../../test/bag-looks.ts";
import type { MachineOptions } from "../../test/mock/devices/machine.ts";
import { celsius, millimeters } from "../../test/mock/server/units.ts";
import type { Simulation } from "../../test/mock/simulate.ts";
import type { Drive } from "./drive.ts";

type Find = (within: Page | Locator) => Locator;

/**
 * One picture in the design guide: how somebody gets there, and what to point at.
 *
 * `marks` name parts of the screen. The guide writes about each by its name, and the numbers on the picture are placed where the
 * parts really are. They're found as the tests find them: by what they're called on the screen.
 */
export interface Screen {
  /** What's different about the machine. */
  machine?: MachineOptions;
  /** What's in Decaid before Ritual opens. */
  begin?: (decaid: Simulation) => void;
  /** Whether nobody has been through first-time setup yet. */
  isNew?: boolean;
  go: (d: Drive) => Promise<void>;
  marks?: Record<string, Find>;
  /** Show only this part of the screen, with some room around it. */
  crop?: Find;
}

/** So little water that it has to be filled before the machine wakes by itself. */
/** The clock and the water, on black. */
const widgets =
  (layout: "low" | "corners") =>
  ({ store, machine, presence, coffees }: Simulation): void => {
    // The page's own clock in these pictures.
    const now = Date.UTC(2026, 0, 1, 8);
    const flush = "Cleaning/Forward flush";
    const roastDate = new Date(now - 9 * 86_400_000).toISOString();
    coffees.service.add({ roaster: "Northside", name: "Kiamabara" }, { weight: 250, weightRemaining: 140, roastDate });
    store.service.state.kept.ritual = {
      screensaver: {
        shows: "black",
        layout,
        widgets: {
          topLeft: "clock",
          topRight: "coffee",
          bottomLeft: "cleaning",
          bottomRight: "water",
          wide: "none",
        },
      },
      cleanings: {
        done: { [flush]: now - 4 * 86_400_000 },
        reminders: { [flush]: { every: 7, countsWaterOnly: false } },
      },
      waterUse: { refill: measured(44, 1) },
    };
    machine.service.state.waterLevel = millimeters(31);
    const early = { id: "early", time: "06:30", daysOfWeek: [], enabled: true };
    Object.assign(presence.service.state, { schedules: [early] });
  };
const goToSleep = async (d: Drive): Promise<void> => {
  await open(d);
  await d.press("Put the machine to sleep");
  await d.until(() => d.page.getByRole("main", { name: "Asleep" }).isVisible());
};

const lowWater = ({ machine, presence }: Simulation): void => {
  machine.service.state.waterLevel = millimeters(9);
  Object.assign(presence.service.state, {
    sleepsAfter: 4,
    schedules: [{ id: "early", time: "06:30", daysOfWeek: [], enabled: true }],
  });
};

// --- Finding a part

const button =
  (name: string | RegExp): Find =>
  (within) =>
    within.getByRole("button", { name, exact: true });
const text =
  (words: string | RegExp): Find =>
  (within) =>
    within.getByText(words, { exact: true });
type Role =
  | "group"
  | "dialog"
  | "region"
  | "slider"
  | "switch"
  | "list"
  | "img"
  | "checkbox"
  | "status"
  | "heading"
  | "paragraph";
const role =
  (kind: Role, name?: string | RegExp): Find =>
  (within) =>
    within.getByRole(kind, name === undefined ? {} : { name, exact: true });
const group = (name: string | RegExp) => role("group", name);
/** One that says this, among other things. */
const saying =
  (find: Find, words: string | RegExp): Find =>
  (within) =>
    find(within).filter({ hasText: words });
const css =
  (selector: string): Find =>
  (within) =>
    within.locator(selector);
const bar: Find = css("header button[aria-expanded]");
const inBar =
  (words: string | RegExp): Find =>
  (within) =>
    bar(within).getByText(words, { exact: true });
/** In the sheet or the menu that's open, and not on the page behind it. */
const inSheet =
  (find: Find): Find =>
  (within) =>
    find(within.getByRole("dialog"));
const first =
  (find: Find): Find =>
  (within) =>
    find(within).first();
/** Everything that any of these finds, as one part. */
const all =
  (one: Find, ...others: readonly Find[]): Find =>
  (within) =>
    others.reduce((found, other) => found.or(other(within)), one(within));
/** The part that it's in. */
const around =
  (find: Find): Find =>
  (within) =>
    find(within).first().locator("..");
/** A ring with a handle, without its name and its buttons. */
const dial = (name: string) => around(role("slider", name));
const headline = (words: string | RegExp) => saying(css("h1"), words);
const toTap = saying(role("paragraph"), "on the group head");
const chart = role("img", "Pressure, flow, and weight");

// --- What's in the kitchen

const DAY_MS = 86_400_000;
/** The mock's clock begins then. */
const TODAY = Date.UTC(2026, 0, 1, 8);
const daysAgo = (days: number) => new Date(TODAY - days * DAY_MS).toISOString();
const PITCHER = 312;

interface Before {
  readonly days: number;
  readonly grind: string;
  readonly out: number;
  readonly seconds: number;
  readonly stars?: number;
  readonly tastes?: readonly string[];
  readonly notes?: string;
}
const HUILA_SHOTS: readonly Before[] = [
  { days: 4, grind: "2.6", out: 37.2, seconds: 20, stars: 2, tastes: ["sour"], notes: "Gushed at the end" },
  { days: 3, grind: "2.5", out: 35.8, seconds: 23, stars: 2, tastes: ["sour", "thin"] },
  { days: 2, grind: "2.4", out: 36.1, seconds: 27, stars: 4, tastes: [], notes: "Sweet, cocoa" },
];

/** Three coffees, and a few shots of the first. */
function shelf(decaid: Simulation, shots: readonly Before[] = HUILA_SHOTS): void {
  const { coffees, history, workflow } = decaid;
  Object.assign(workflow.service.state.current.context, { grinderSetting: "2.4" });
  const { id } = coffees.service.add(
    { roaster: "Northside", name: "Huila", country: "Colombia", processing: "Washed", notes: "Cherry, caramel, cocoa" },
    { weight: 250, weightRemaining: 162, roastDate: daysAgo(12) },
  );
  coffees.service.add(
    { roaster: "Northside", name: "Decaf" },
    { weight: 250, weightRemaining: 14, roastDate: daysAgo(20) },
    { weight: 250, weightRemaining: 231, roastDate: daysAgo(9) },
  );
  coffees.service.add(
    { roaster: "Harbor", name: "Kieni", country: "Kenya", processing: "Washed", notes: "Blackcurrant, rhubarb" },
    { weight: 250, weightRemaining: 148, roastDate: daysAgo(31) },
  );
  for (const [index, { days, grind, out, seconds, stars, tastes = [], notes }] of shots.entries()) {
    history.service.add({
      id: `before-${index}`,
      timestamp: daysAgo(days),
      workflow: {
        ...workflow.service.state.current,
        context: {
          coffeeName: "Huila",
          coffeeRoaster: "Northside",
          targetDoseWeight: 18,
          targetYield: 36,
          grinderSetting: grind,
          extras: { ritual: { coffeeId: id } },
        },
      },
      annotations: {
        actualYield: out,
        ...(stars && { enjoyment: stars * 2 }),
        ...(notes && { espressoNotes: notes }),
        extras: { ritual: { seconds, tastes: [...tastes] } },
      },
    });
  }
}

const WITH_PICTURES: Readonly<Record<string, unknown>> = {
  Huila: { ...LOOKS.sideways, brand: { ...LOOKS.sideways.brand, text: "NORTHSIDE" } },
  Decaf: LOOKS.script,
  Kieni: LOOKS.sticker,
};
/** `but` has none, as a coffee that was typed. */
const pictured =
  (but?: string) =>
  (decaid: Simulation): void => {
    shelf(decaid);
    decaid.store.service.state.kept.ritual = { preferences: { bagPictures: true } };
    for (const bean of decaid.coffees.service.state.beans.values())
      if (bean.name !== but) bean.extras = { ritual: { version: 1, look: WITH_PICTURES[bean.name] } };
  };

/** More than are found at a glance, with what some were rated. */
function manyCoffees(decaid: Simulation): void {
  shelf(decaid);
  const { coffees, history, workflow } = decaid;
  const more = [
    ["Lantern", "Gedeb", "Ethiopia", "Natural", "Light", 5],
    ["Lantern", "Las Flores", "Colombia", "Anaerobic", "Light", 4],
    ["Lantern", "Nightfall", "Brazil", "Natural", "Dark", 3],
    ["Old Mill", "Tarrazu", "Costa Rica", "Honey", "Medium-light", 4],
    ["Old Mill", "Sidra", "Ecuador", "Washed", "Light", undefined],
  ] as const;
  for (const [index, [roaster, name, country, processing, roastLevel, stars]] of more.entries()) {
    const { id } = coffees.service.add(
      { roaster, name, country, processing },
      {
        weight: 250,
        weightRemaining: 210 - index * 30,
        roastDate: daysAgo(8 + index),
        roastLevel,
        archived: name === "Nightfall",
      },
    );
    if (stars === undefined) continue;
    history.service.add({
      id: `of-${name}`,
      timestamp: daysAgo(40 + index),
      workflow: {
        ...workflow.service.state.current,
        context: { coffeeName: name, coffeeRoaster: roaster, extras: { ritual: { coffeeId: id } } },
      },
      annotations: { enjoyment: stars * 2 },
    });
  }
}
const sortCoffees = async (d: Drive): Promise<void> => {
  await huila(d);
  await d.press("Coffee");
  await d.pass(2);
  await d.press(/^Sort and filter/);
  await d.pass(2);
  await d.press("Best rated", /^Open bag/, /^Light/);
};

/** Some drinks from before, as Ritual notes them, and one that it knows nothing about. */
function drinksBefore(decaid: Simulation): void {
  shelf(decaid, []);
  const { coffees, history, workflow } = decaid;
  const idOf = (name: string) =>
    coffees.service.state.beans.get(name)?.id ??
    [...coffees.service.state.beans.values()].find((bean) => bean.name === name)?.id;
  const add = (
    hours: number,
    coffee: string,
    out: number,
    seconds: number,
    stars: number,
    drink?: object,
    more: object = {},
  ) =>
    history.service.add({
      id: `drink-${hours}`,
      timestamp: daysAgo(hours / 24),
      workflow: {
        ...workflow.service.state.current,
        context: {
          coffeeName: coffee,
          coffeeRoaster: coffee === "Kieni" ? "Harbor" : "Northside",
          targetDoseWeight: 18,
          targetYield: 36,
          grinderSetting: "2.4",
          extras: { ritual: { coffeeId: idOf(coffee) } },
        },
      },
      annotations: {
        actualYield: out,
        ...(stars && { enjoyment: stars * 2 }),
        ...more,
        extras: { ritual: { seconds, tastes: [], ...(drink && { drink }) } },
      },
    });
  const milk = { id: "whole", name: "Whole", density: 1.03, inDrink: 130, poured: 160, seconds: 30 };
  const flatWhite = { kind: "flatWhite", name: "Flat White", like: "flatWhite", milk };
  add(0.2, "Huila", 36.1, 27, 4, flatWhite, { espressoNotes: "Sweet, cocoa" });
  add(1, "Kieni", 35.8, 29, 5, { kind: "espresso", name: "Espresso", like: "espresso" });
  const water = { amount: 120, temperature: 85 };
  add(26, "Decaf", 38, 31, 3, { kind: "americano", name: "Americano", like: "americano", water });
  add(33, "Huila", 35.8, 23, 2, flatWhite);
  add(70, "Huila", 37.2, 20, 0);
  add(71, "Huila", 36.4, 26, 4, { ...flatWhite, kind: "latte", name: "Latte", like: "latte" });
}

/** A grinder that Ritual knows, and that no other app has changed. */
function grinder({ grinder: { service } }: Simulation): void {
  const burrs = [{ id: "a", size: 63, shape: "conical" }];
  service.addRecord("one", "Niche Zero", {
    burrSize: 63,
    burrType: "conical",
    settingSmallStep: 0.1,
    extras: { ritual: { version: 1, brand: "Niche", model: "Zero", burrs, burrsIn: "a", step: 0.1 } },
  });
}

/** Two months of them, with a drink noted lately. */
function manyShots(decaid: Simulation): void {
  grinder(decaid);
  const { history, workflow, store } = decaid;
  const coffees = [
    ["Huila", "Northside"],
    ["Kieni", "Harbor"],
    ["Kiamabara", "Northside"],
    ["Decaf", "Northside"],
    ["Los Pirineos", "Harbor"],
  ] as const;
  const milk = { id: "whole", name: "Whole", density: 1.03, inDrink: 190, poured: 215, seconds: 34 };
  const drinks = [
    { kind: "latte", name: "Latte", like: "latte", milk },
    { kind: "flatWhite", name: "Flat White", like: "flatWhite", milk: { ...milk, inDrink: 130, poured: 160 } },
    { kind: "latte", name: "Latte", like: "latte", milk },
    { kind: "espresso", name: "Espresso", like: "espresso" },
    { kind: "americano", name: "Americano", like: "americano", water: { amount: 120, temperature: 85 } },
  ];
  for (let index = 0; index < 124; index++) {
    const [coffeeName, coffeeRoaster] = coffees[Math.floor(((index * index) / 124) * 0.04) % 5]!;
    const drink = index < 70 ? { drink: drinks[(index * 3 + (index % 4)) % 5] } : {};
    history.service.add({
      id: `many-${index}`,
      timestamp: daysAgo(index / 2 + 0.1),
      workflow: {
        ...workflow.service.state.current,
        context: {
          coffeeName,
          coffeeRoaster,
          targetDoseWeight: 18,
          targetYield: 36,
          grinderSetting: "2.4",
          grinderModel: "Niche Zero",
        },
      },
      annotations: { actualYield: 36 + (index % 5) / 2, extras: { ritual: { seconds: 26 + (index % 6), ...drink } } },
    });
  }
  const flush = "Cleaning/Forward flush";
  store.service.state.kept.ritual = { cleanings: { done: { [flush]: Date.parse(daysAgo(4)) } } };
}

const measured = (mm: number, size: number) => ({ mm, size, times: 3 });

// --- Ways to get somewhere, shared by many pictures

const open = async (d: Drive): Promise<void> => {
  await d.untilText("Ready");
};
/** Setup, with Huila. */
const huila = async (d: Drive): Promise<void> => {
  await open(d);
  await d.press(/^Coffee:/, /^Huila/);
  await d.pass(2);
};
/** Setup, with Huila and something else than an Espresso. */
const setup =
  (drink: string) =>
  async (d: Drive): Promise<void> => {
    await huila(d);
    await d.chooseDrink(drink);
    await d.pass(2);
  };
/** The same with the last shot from today, which has a chart, unlike those that were in Decaid already. */
const afterAnEspresso =
  (drink: string) =>
  async (d: Drive): Promise<void> => {
    await huila(d);
    await espresso(d);
    await d.press("4 stars");
    await d.press("Next drink");
    await d.put(0);
    await d.chooseDrink(drink);
    await d.pass(2);
  };
const toBrew = async (d: Drive): Promise<void> => {
  await d.press("Next: Brew");
  await d.pass(2);
};
/** Until this much is in the cup. */
const pour = async (d: Drive, weight: number): Promise<void> => {
  d.at("espresso");
  await d.until(() => d.load >= weight);
};
/** The whole shot, for a drink that has more coming. */
const pull = async (d: Drive): Promise<void> => {
  await toBrew(d);
  d.at("espresso");
  await d.untilText("Next: Milk");
  await d.pass(6);
};
const toMilk = async (d: Drive): Promise<void> => {
  await pull(d);
  await d.put(0, 3);
  await d.untilText("Empty pitcher on the scale");
};
const zeroPitcher = async (d: Drive): Promise<void> => {
  await d.put(PITCHER);
  await d.zero("Yes, zero it");
};
/** The pitcher with this much milk in it. */
const weighMilk = async (d: Drive, milk: number): Promise<void> => {
  await zeroPitcher(d);
  await d.put(PITCHER + milk, 3);
};
const liftMilk = async (d: Drive, milk = 163): Promise<void> => {
  await weighMilk(d, milk);
  await d.put(0, 3);
};
/** On to what the timer says. */
const steam = async (d: Drive, seconds: number): Promise<void> => {
  await d.pass(2);
  d.at("steam");
  await d.until(() => text(`${seconds}s`)(d.page).first().isVisible());
};
const purge = async (d: Drive): Promise<void> => {
  await d.untilStatus("Tap Stop to purge");
  d.at("steam");
};
const flatWhite = async (d: Drive): Promise<void> => {
  await setup("Flat White")(d);
  await toMilk(d);
};
/** Until its milk only has to be poured. */
const steamed = async (d: Drive): Promise<void> => {
  await flatWhite(d);
  await liftMilk(d);
  await steam(d, 14);
  await d.untilText("On time");
  d.at("steam");
  await d.untilText("Pour the milk into the cup");
};
const finishFlatWhite = async (d: Drive): Promise<void> => {
  await liftMilk(d);
  await steam(d, 9);
  await purge(d);
  await d.untilText("Finish");
  await d.press("Finish");
  await d.untilText("Next drink");
  await d.pass(2);
};
const espresso = async (d: Drive): Promise<void> => {
  await toBrew(d);
  d.at("espresso");
  await d.untilText("Next drink");
  await d.pass(3);
};
const tab = async (d: Drive, name: string): Promise<void> => {
  await open(d);
  await d.press(name);
  await d.pass(2);
};
const settings = async (d: Drive, page: string): Promise<void> => {
  await open(d);
  await d.press("Settings", page);
  await d.pass(1);
};
const cleaning = async (d: Drive): Promise<void> => {
  await tab(d, "Clean");
  await d.press(/^Forward Flush\s*Not/);
};
const cleaningRun = async (d: Drive): Promise<void> => {
  await cleaning(d);
  await d.press("Next: Run");
  await d.pass(2);
};
const calibrate = async (d: Drive): Promise<void> => {
  await open(d);
  await d.chooseDrink("Hot Chocolate");
  await d.press("Next: Milk");
  await d.pass(2);
  await d.press("Fine-tuning", "Calibrate");
};
const calibrateReady = async (d: Drive): Promise<void> => {
  await calibrate(d);
  await d.put(PITCHER);
  await d.zero("Zero it");
  await d.put(PITCHER + 122);
  await d.press("Next");
  await d.pass(2);
};
const toWater = async (d: Drive): Promise<void> => {
  await setup("Americano")(d);
  await toBrew(d);
  d.at("espresso");
  await d.untilText("Skip Water");
  await d.pass(2);
};
/** Green Tea, poured. */
const tea = async (d: Drive): Promise<void> => {
  await d.put(PITCHER, 4);
  d.at("hotWater");
  await d.untilText("Take it out now");
};
/** What an AI could say about a bag. */
const SCANNED = {
  ritual: 1,
  photo: true,
  roaster: "Northside",
  name: "Gedeb",
  country: "Ethiopia",
  region: null,
  variety: ["Heirloom"],
  process: "Washed",
  roastLevel: "light",
  roastDate: null,
  weightGrams: 250,
  tastingNotes: ["Bergamot", "Peach", "Honey"],
  fromWeb: ["process"],
};
/** A drawn bag takes the camera's place. It's text because it runs in the page, whose types aren't known here. */
const SHOW_BAG = `{
  const drawn = document.createElement("canvas");
  [drawn.width, drawn.height] = [1600, 1200];
  const context = drawn.getContext("2d");
  const box = (color, x, y, width, height) => {
    context.fillStyle = color;
    context.fillRect(x, y, width, height);
  };
  const write = (text, size, y) => {
    context.font = "600 " + size + "px sans-serif";
    context.fillText(text, 800, y);
  };
  const draw = () => {
    box("#4b5157", 0, 0, 1600, 1200);
    box("#3a3f44", 0, 900, 1600, 300);
    box("#b98a5a", 480, 120, 640, 960);
    box("#a67a4d", 480, 120, 640, 90);
    box("#f3ead9", 560, 360, 480, 440);
    context.fillStyle = "#33291f";
    context.textAlign = "center";
    write("HARBOR", 44, 440);
    write("Gedeb", 96, 560);
    write("Ethiopia, natural", 40, 640);
    write("Blueberry, jasmine", 36, 710);
  };
  draw();
  // The page's own clock stands still here, and a camera doesn't.
  const ticks = new Blob(["setInterval(() => postMessage(0), 30)"], { type: "text/javascript" });
  new Worker(URL.createObjectURL(ticks)).onmessage = draw;
  const getUserMedia = async () => drawn.captureStream(30);
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
}`;

/** As in a shop: a bag in front of white. It's a PNG in base64. */
const BAG_PHOTO = `(() => {
  const drawn = document.createElement("canvas");
  [drawn.width, drawn.height] = [900, 1100];
  const context = drawn.getContext("2d");
  const box = (color, x, y, width, height) => {
    context.fillStyle = color;
    context.fillRect(x, y, width, height);
  };
  const write = (text, size, y) => {
    context.font = "600 " + size + "px sans-serif";
    context.fillText(text, 450, y);
  };
  box("#ffffff", 0, 0, 900, 1100);
  box("#e9e9e7", 150, 1010, 600, 26);
  box("#1f6f6b", 170, 90, 560, 930);
  box("#195b58", 170, 90, 560, 86);
  box("#f4e9d6", 250, 360, 400, 400);
  context.fillStyle = "#23302f";
  context.textAlign = "center";
  write("NORTHSIDE", 40, 450);
  write("Huila", 104, 580);
  write("Colombia, washed", 36, 660);
  return drawn.toDataURL("image/png").split(",")[1];
})()`;

const SHOWN = `new Promise((resolve) => {
  const video = document.querySelector("video");
  let left = 5;
  const next = () => (left-- > 0 ? video.requestVideoFrameCallback(next) : resolve());
  next();
})`;

const connectGoogle = async (d: Drive): Promise<void> => {
  // Nothing real is asked: this is all there is of Google.
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  await d.page.route("https://generativelanguage.googleapis.com/**", (route) => route.fulfill({ headers, json: {} }));
  await tab(d, "Coffee");
  await d.press("Add a coffee");
  await d.press("Scan bag");
  await d.press("Set up automatic scanning");
  await d.page.getByRole("button", { name: /^Google/ }).tap();
  await d.press("Open link on tablet");
  await d.page.getByLabel("The key").fill("a-made-up-key-0123456789");
  await d.untilText("The key works.");
};
const recipes = ({ store }: Simulation): void => {
  const row = (name: string, coffee: string, index: number, grind: number) => ({
    id: `other-${index}`,
    name,
    beanName: coffee,
    beanRoaster: "Northside",
    capturedAt: daysAgo(index + 1),
    dashboardVariables: { dose: 18, drink: 36, grind },
  });
  store.service.state.kept["dye2.reaplugin"] = {
    recipes: [
      row("Morning Flat White", "Huila", 0, 2.4),
      row("Kona Espresso", "Kona", 1, 3.1),
      row("Black Apple", "Black Apple", 2, 2.8),
      row("Second Espresso", "Huila", 3, 2.7),
      row("Sunday Cortado", "Kieni", 4, 2.2),
      row("Decaf", "Decaf", 5, 2.9),
    ],
  };
};
interface Shared {
  readonly workflow: { readonly context: Record<string, unknown>; readonly steamSettings: Record<string, unknown> };
}
/** A favorite that another app has changed since. */
const changedElsewhere = async (d: Drive): Promise<void> => {
  await huila(d);
  await d.press(/^Drink: /, "Flat White is a favorite", "Close");
  await d.chooseDrink("Flat White");
  await d.pass(5);
  const { recipes: rows } = d.decaid.store.service.state.kept["dye2.reaplugin"] as { recipes: Shared[] };
  Object.assign(rows[0]!.workflow.context, { grinderSetting: "2.2" });
  Object.assign(rows[0]!.workflow.steamSettings, { duration: 34 });
  await d.page.evaluate('document.dispatchEvent(new Event("visibilitychange"))');
  await d.untilText("Another app changed your Flat White.");
};
const visualizer = ({ plugins }: Simulation): void => {
  plugins.service.state.visualizer.settings = { Username: "somebody", Password: { isSet: true } };
};
const passUntil = async (d: Drive, words: string): Promise<void> => {
  for (let second = 0; second < 120; second++) {
    if (await text(words)(d.page).isVisible()) return;
    await d.pass(1);
  }
  throw new Error(`It never said "${words}".`);
};
const openMenu = async (d: Drive): Promise<void> => {
  await setup("Flat White")(d);
  await d.press(/^Drink: /);
};

/** By name, in the order of the guide. */
export const screens = {
  // --- The shell
  "bar-battery": {
    begin: ({ scale }) => (scale.service.state.battery = 18),
    go: open,
    crop: bar,
  },
  "bar-low": {
    go: async (d) => {
      await open(d);
      d.decaid.machine.service.state.waterLevel = millimeters(9);
      await d.untilText("Water 9mm");
    },
    crop: bar,
  },
  "bar-ready": { go: open, crop: bar },
  "bar-heating": {
    begin: ({ machine }) => (machine.service.state.groupTemperature = celsius(71)),
    go: (d) => d.pass(3),
    crop: bar,
  },
  "bar-no-scale": {
    begin: ({ scale }) => (scale.service.state.connected = false),
    go: (d) => d.untilStatus("Scale unavailable"),
    crop: bar,
  },
  "bar-tea": {
    go: async (d) => {
      await tab(d, "Hot Water");
      await tea(d);
      await d.pass(4);
    },
    crop: bar,
  },
  "bar-tea-ready": {
    go: async (d) => {
      await tab(d, "Hot Water");
      await tea(d);
      await d.press("Drinks");
      await d.pass(121);
      await d.untilText("Tea ready");
    },
    crop: bar,
  },
  details: {
    begin: (decaid) => (shelf(decaid), grinder(decaid)),
    go: async (d) => {
      await open(d);
      await bar(d.page).tap();
    },
    marks: {
      bar: bar,
      machine: inSheet(around(around(text("DE1Pro")))),
      scale: inSheet(around(around(text("Mock Scale")))),
      battery: inSheet(text("100%")),
      grinders: inSheet(around(text("Grinders"))),
    },
  },
  "details-no-scale": {
    begin: ({ scale }) => (scale.service.state.connected = false),
    go: async (d) => {
      await d.untilStatus("Scale unavailable");
      await bar(d.page).tap();
    },
    marks: { reconnect: inSheet(button("Reconnect")) },
  },
  "details-teas": {
    go: async (d) => {
      await tab(d, "Hot Water");
      await tea(d);
      await d.press("Make another", "Black Tea");
      await d.put(0);
      await tea(d);
      await d.pass(125);
      await bar(d.page).tap();
    },
    marks: { ready: inSheet(saying(css("li"), "Ready")), steeping: inSheet(saying(css("li"), "Black Tea")) },
  },
  // --- The page around it
  shell: {
    begin: shelf,
    go: setup("Flat White"),
    marks: {
      "tabs for making": css('nav[aria-label="Making"]'),
      "other tabs": css('nav[aria-label="More"]'),
      "open tab": button("Drinks"),
      sleep: button("Put the machine to sleep"),
      "top bar": bar,
      settings: button("Settings"),
      steps: first(role("list")),
      next: button("Next: Brew"),
    },
  },
  // --- Setup
  setup: {
    begin: (decaid) => (shelf(decaid), grinder(decaid)),
    go: async (d) => {
      await setup("Flat White")(d);
      await d.press(/^Grinder:/, /^Niche Zero/);
      await d.type("Grind", "2.4");
      await d.pass(1);
    },
    marks: {
      earlier: button("Earlier drinks"),
      dose: css("[data-filling]"),
      values: around(button(/^Dose:/)),
      drink: button(/^Drink:/),
      style: button(/^Style:/),
      coffee: button(/^Coffee:/),
      profile: button(/^Profile:/),
      milk: button(/^Milk:/),
      grind: group("Grind"),
      grinder: text("Niche Zero"),
      next: button("Next: Brew"),
    },
  },
  "setup-weighing": {
    begin: shelf,
    go: async (d) => {
      await setup("Flat White")(d);
      await d.put(18);
    },
    marks: { band: css("[data-filling]") },
  },
  "setup-changed": {
    begin: shelf,
    go: async (d) => {
      await setup("Flat White")(d);
      await d.type("Grind", "2.3");
      await d.press(/^Temperature:/, "More temperature");
      await d.pass(1);
    },
    marks: { dot: first(role("img", "not saved")), panel: role("dialog", "Temperature"), reset: button("Reset") },
  },
  "setup-last-taste": {
    begin: (decaid) => shelf(decaid, HUILA_SHOTS.slice(0, 1)),
    go: setup("Espresso"),
    marks: { "what may help": text(/^Last one was sour/) },
  },
  "setup-low-bag": {
    begin: shelf,
    go: async (d) => {
      await open(d);
      await d.press(/^Coffee:/, /^Decaf/);
      await d.pass(2);
    },
    marks: {
      "low bag": text(/^Only 14g left/),
      "new bag": button("New bag"),
      "another bag": button("Use the 231g bag"),
    },
  },
  "setup-use-last-shot": {
    begin: shelf,
    go: async (d) => {
      await huila(d);
      await espresso(d);
      await d.press("Next drink");
      await d.chooseDrink("Flat White");
      await d.pass(1);
    },
    marks: { "rate the last one": around(text(/^Rate the last Espresso/)), convert: button("Convert last shot") },
  },
  "setup-look-back": {
    begin: shelf,
    go: async (d) => {
      await flatWhite(d);
      await d.press(/Brew \d/, /^Flat White \d+g/);
      await d.pass(1);
    },
    marks: {
      locked: button(/^(Coffee|Profile):/),
      "open milk": button(/^Milk:/),
      "back to milk": button("Back to Milk"),
    },
  },
  "setup-chocolate": {
    go: async (d) => {
      await open(d);
      await d.chooseDrink("Hot Chocolate");
      await d.pass(1);
    },
    marks: { chocolate: css("[data-filling]"), amounts: around(button(/^Chocolate:/)) },
  },
  "setup-water": {
    begin: (decaid) => {
      shelf(decaid);
      decaid.store.service.state.kept.ritual = { waterUse: { espresso: measured(2, 54), steam: measured(1, 20) } };
    },
    go: async (d) => {
      await huila(d);
      d.decaid.machine.service.state.waterLevel = millimeters(7.2);
      await d.chooseDrink("Flat White");
      await d.pass(3);
    },
    marks: { "what to do": text(/^Add water/), level: inBar("Water 7mm") },
  },
  "sheet-coffee": {
    begin: shelf,
    go: async (d) => {
      await huila(d);
      await d.press(/^Coffee:/);
    },
    marks: {
      coffee: inSheet(button(/^Huila/)),
      manage: button("Manage coffees"),
    },
  },
  "sheet-milk": {
    begin: shelf,
    go: async (d) => {
      await setup("Flat White")(d);
      await d.press(/^Milk: Whole/);
    },
    marks: {
      milk: inSheet(button(/^Whole/)),
      edit: inSheet(first(button("Edit"))),
      add: button("Add a milk"),
    },
  },
  "sheet-milk-edit": {
    begin: shelf,
    go: async (d) => {
      await setup("Flat White")(d);
      await d.press(/^Milk: Whole/, "Edit");
    },
    marks: { weight: inSheet(group(/1ml/i)), calibration: inSheet(around(button("Calibrate"))) },
  },
  "sheet-grinder-add": {
    begin: shelf,
    go: async (d) => {
      await open(d);
      await bar(d.page).tap();
      await d.press("Add a grinder");
      await d.type("Brand", "Niche");
      await d.type("Model", "Zero");
      await d.type("Size (mm)", "63");
      await d.press("Conical");
    },
  },
  "sheet-profile": {
    begin: shelf,
    go: async (d) => {
      await huila(d);
      await d.press(/^Profile:/);
      await d.pass(1);
    },
  },
  // --- Drinks and styles
  "drink-menu": {
    begin: shelf,
    go: async (d) => {
      await openMenu(d);
      await d.press("Flat White is a favorite", "Cortado is a favorite");
    },
    marks: {
      favorites: role("region", "Favorites"),
      section: role("region", "Strong"),
      heart: button("Flat White is a favorite"),
      edit: button("Edit Flat White"),
      add: button("Add a drink"),
    },
  },
  "drink-own-shot": {
    begin: shelf,
    go: async (d) => {
      await openMenu(d);
      await d.press("Add a drink");
      await d.type("Name", "Morning Cortado");
      await d.page.getByRole("group", { name: "Start from" }).getByRole("button", { name: "Cortado" }).tap();
      await d.page.getByRole("switch", { name: "Use the coffee's settings" }).tap();
      await group("Ratio")(d.page).getByRole("button", { name: "Set" }).tap();
    },
    marks: {
      "start from": inSheet(group("Start from")),
      "use the coffee's": role("switch", "Use the coffee's settings"),
      "own values": inSheet(group(/^(Ratio|Dose|Temperature)$/)),
    },
  },
  "style-add": {
    begin: shelf,
    go: async (d) => {
      await setup("Flat White")(d);
      await d.press("Style: As Usual. Change", "Add a style");
      await d.type("Name", "Longer Shot");
      await d.press("Set milk temperature", "Set ratio");
      await d.repeat("More ratio", 5);
    },
    marks: {
      "change by": inSheet(first(group("Milk temperature"))),
      "set to": inSheet(first(group("Ratio"))),
      "as usual": inSheet(first(group("Dose"))),
    },
  },
  "style-menu": {
    begin: shelf,
    go: async (d) => {
      await setup("Flat White")(d);
      await d.press("Style: As Usual. Change", "Add a style");
      await d.type("Name", "Longer Shot");
      await d.press("Set milk temperature", "Set ratio");
      await d.repeat("More ratio", 5);
      await d.press("Add");
      await d.press("Style: Longer Shot. Change");
    },
  },
  // --- Brew
  brew: {
    begin: shelf,
    go: async (d) => {
      await afterAnEspresso("Flat White")(d);
      await toBrew(d);
    },
    marks: {
      drink: button(/^Flat White \d+g/),
      cup: around(text("In the cup")),
      time: around(text("Time")),
      yield: group("Yield"),
      temperature: group("Temperature"),
      chart,
      "what to tap": toTap,
      "start over": button("Start over"),
    },
  },
  "brew-heating": {
    begin: ({ machine }) => (machine.service.state.groupTemperature = celsius(71)),
    go: async (d) => {
      await d.press("Next: Brew");
      await d.pass(1);
    },
    marks: { "not ready": text(/^Heating, /), warning: inBar(/^Group /) },
  },
  "brew-pouring": {
    begin: shelf,
    go: async (d) => {
      await afterAnEspresso("Flat White")(d);
      await toBrew(d);
      await pour(d, 21);
    },
    marks: {
      weight: around(text("In the cup")),
      time: around(text("Time")),
      "pressure and flow": all(group("Pressure"), group("Flow")),
      chart,
      stop: button("Stop"),
    },
  },
  "brew-rate-last": {
    begin: shelf,
    go: async (d) => {
      await huila(d);
      await espresso(d);
      await d.press("Next drink");
      await d.put(0);
      await d.press("Later");
      await toBrew(d);
      await pour(d, 14);
    },
    marks: { "rate the last one": around(text(/^Rate the last Espresso/)) },
  },
  "brew-dripping": {
    begin: shelf,
    go: async (d) => {
      await setup("Flat White")(d);
      await pull(d);
    },
    marks: { lift: text(/^Lift the cup/), next: button("Next: Milk") },
  },
  "brew-stopped": {
    begin: shelf,
    go: async (d) => {
      await setup("Flat White")(d);
      await toBrew(d);
      await pour(d, 12);
      d.at("espresso");
      await d.untilText("Brew again");
    },
    marks: { again: button("Brew again"), anyway: button("Continue anyway") },
  },
  "brew-look-back": {
    begin: shelf,
    go: async (d) => {
      await afterAnEspresso("Flat White")(d);
      await toMilk(d);
      await d.press(/Brew \d/);
      await d.pass(1);
    },
    marks: { result: saying(role("paragraph"), "previous"), chart, back: button("Back to Milk") },
  },
  "brew-no-scale": {
    begin: shelf,
    go: async (d) => {
      await setup("Flat White")(d);
      await toBrew(d);
      d.decaid.scale.service.state.connected = false;
      await d.untilStatus("Scale unavailable");
    },
    marks: { unavailable: text("Unavailable"), reconnect: button("Reconnect") },
  },
  "brew-detergent": {
    begin: shelf,
    go: async (d) => {
      await huila(d);
      await d.press("Clean", /^Forward Flush\s*Not/, "Next: Run");
      await d.pass(2);
      d.at("espresso");
      await d.untilStatus("Cleaning");
      await d.untilStatus("Ready");
      await d.press("Drinks");
      await d.pass(1);
    },
    marks: { rinse: button("Rinse"), ignore: button("Ignore") },
  },
  "sheet-start-over": {
    begin: shelf,
    go: async (d) => {
      await flatWhite(d);
      await d.press("Start over");
    },
  },
  // --- Milk
  milk: {
    begin: shelf,
    go: flatWhite,
    marks: {
      "what to do": headline("Empty pitcher on the scale"),
      band: css("[data-filling]"),
      "which milk": button(/^Milk: /),
      "in the drink": button(/^Milk in the drink: /),
      "steam time": button(/^Steam time: /),
      "fine-tuning": button("Fine-tuning"),
      skip: button("Skip Milk"),
    },
  },
  "milk-swap": {
    begin: shelf,
    go: async (d) => {
      await setup("Flat White")(d);
      await pull(d);
      await d.press("Next: Milk");
      await d.pass(2);
    },
  },
  "milk-pitcher": {
    begin: shelf,
    go: async (d) => {
      await flatWhite(d);
      await d.put(PITCHER);
    },
    marks: { question: headline("Is this the empty pitcher?"), zero: button("Yes, zero it") },
  },
  "milk-pouring": {
    begin: shelf,
    go: async (d) => {
      await flatWhite(d);
      await zeroPitcher(d);
      await d.put(PITCHER + 77, 1);
    },
    marks: { "zero again": button("Zero again"), "to go": text("83g to go"), target: text("160g") },
  },
  "milk-on-target": {
    begin: shelf,
    go: async (d) => {
      await flatWhite(d);
      await weighMilk(d, 160);
    },
    marks: { "weigh again": button("Weigh again"), "on target": text("On target") },
  },
  "milk-fitted": {
    begin: shelf,
    go: async (d) => {
      await flatWhite(d);
      await weighMilk(d, 190);
    },
    marks: { over: text("30g over"), "fitted time": text(/^Steams 3\ds now/) },
  },
  "milk-lifted": {
    begin: shelf,
    go: async (d) => {
      await flatWhite(d);
      await liftMilk(d);
    },
    marks: {
      "where to tap": headline(/on the group head$/),
      "what it's for": text(/for 163g of Whole Milk$/),
      "when it stops": text("Stops by itself at 35s"),
    },
  },
  "milk-fine-tuning": {
    begin: shelf,
    go: async (d) => {
      await flatWhite(d);
      await weighMilk(d, 180);
      await d.press(/^Steam time: /, "Less steam time", /^Steam time: /, "Fine-tuning", "Only for Flat White");
      await d.pass(1);
    },
    marks: {
      "which drinks": inSheet(button("Use for all drinks")),
      "more milk": inSheet(role("switch", "More milk, more time")),
      calibrate: inSheet(button("Calibrate")),
      minimum: inSheet(group("Least that the pitcher needs")),
      "make it the minimum": inSheet(button(/^Make/)),
      "its steam": inSheet(button("Change")),
    },
  },
  "milk-no-scale": {
    begin: shelf,
    go: async (d) => {
      await flatWhite(d);
      d.decaid.scale.service.state.connected = false;
      await d.untilStatus("Scale unavailable");
    },
    marks: { reconnect: button("Reconnect"), poured: button("Poured") },
  },
  steaming: {
    begin: shelf,
    go: async (d) => {
      await flatWhite(d);
      await liftMilk(d);
      await steam(d, 14);
    },
    marks: { "to go": text("16s to go"), stop: button("Stop") },
  },
  "steaming-soon": {
    begin: shelf,
    go: async (d) => {
      await flatWhite(d);
      await liftMilk(d);
      await steam(d, 27);
    },
  },
  "steaming-on-time": {
    begin: shelf,
    go: async (d) => {
      await flatWhite(d);
      await liftMilk(d);
      await steam(d, 14);
      await d.untilText("On time");
    },
  },
  "steaming-over": {
    begin: shelf,
    go: async (d) => {
      await flatWhite(d);
      await liftMilk(d);
      await steam(d, 14);
      await d.untilText("3s over");
    },
  },
  "steaming-purge": {
    begin: shelf,
    go: async (d) => {
      await flatWhite(d);
      await liftMilk(d);
      await steam(d, 14);
      await d.untilStatus("Tap Stop to purge");
    },
    marks: { purge: button("Stop to purge") },
  },
  "milk-steamed": {
    begin: shelf,
    go: steamed,
    marks: { pitcher: around(role("list", "In the pitcher")), finish: button("Finish") },
  },
  "milk-stopped": {
    begin: shelf,
    go: async (d) => {
      await flatWhite(d);
      await liftMilk(d);
      await steam(d, 11);
      d.at("steam");
      await d.untilText("Stopped early");
    },
    marks: { "the rest": text(/^Tap Steam again/) },
  },
  "milk-other-drink": {
    begin: shelf,
    go: async (d) => {
      await flatWhite(d);
      await d.press(/^Flat White \d+g/);
      await d.pass(1);
    },
  },
  "milk-mistake": {
    begin: shelf,
    go: async (d) => {
      await flatWhite(d);
      await d.pass(2);
      d.at("espresso");
      await d.untilText("Espresso stopped");
      await d.untilStatus("Ready");
    },
    marks: { brew: button("Brew it"), continue: button("Continue with Milk") },
  },
  "calibrate-pitcher": {
    go: async (d) => {
      await calibrate(d);
      await d.put(PITCHER);
    },
  },
  "calibrate-milk": {
    go: async (d) => {
      await calibrate(d);
      await d.put(PITCHER);
      await d.zero("Zero it");
      await d.put(PITCHER + 122);
    },
  },
  "calibrate-lines": {
    go: async (d) => {
      await calibrate(d);
      d.decaid.scale.service.state.connected = false;
      await d.untilText("Reconnect scale");
    },
  },
  "calibrate-ready": {
    go: calibrateReady,
    marks: {
      reading: inSheet(group("Temperature before steaming")),
      usual: inSheet(group("Is this its usual temperature?")),
    },
  },
  "calibrate-steaming": {
    go: async (d) => {
      await calibrateReady(d);
      await steam(d, 21);
    },
  },
  "calibrate-result": {
    go: async (d) => {
      await calibrateReady(d);
      await steam(d, 21);
      d.at("steam");
      await d.untilText("What was the highest temperature?");
    },
    marks: {
      "highest temperature": inSheet(group("Highest temperature")),
      "before and after": inSheet(text(/^21s for 122g/)),
      "other milks": inSheet(role("switch")),
    },
  },
  // --- Water in a drink
  "water-step": {
    begin: shelf,
    go: toWater,
    marks: { amount: dial("Amount"), settings: button("All settings"), skip: button("Skip Water") },
  },
  "water-step-settings": {
    begin: shelf,
    go: async (d) => {
      await toWater(d);
      await d.press("All settings");
      await d.pass(1);
    },
  },
  "water-step-pouring": {
    begin: shelf,
    go: async (d) => {
      await toWater(d);
      d.at("hotWater");
      await d.until(() => text(/^2\.\doz$/)(d.page).isVisible());
    },
  },
  // --- The summary
  summary: {
    begin: shelf,
    go: async (d) => {
      await afterAnEspresso("Flat White")(d);
      await toMilk(d);
      await finishFlatWhite(d);
    },
    marks: {
      numbers: role("region", "Flat White"),
      stars: group("Rating"),
      tastes: group("Tastes"),
      notes: (within) => within.getByRole("textbox", { name: "Notes" }),
      chart,
      changes: button("Changes?"),
      next: button("Next drink"),
    },
  },
  "summary-unsaved": {
    begin: shelf,
    go: async (d) => {
      await setup("Flat White")(d);
      await d.type("Grind", "2.3");
      await toMilk(d);
      await d.press(
        /^Milk in the drink: /,
        "Less milk in the drink",
        "Less milk in the drink",
        /^Milk in the drink: /,
        /^Steam time: /,
        "More steam time",
        /^Steam time: /,
      );
      await finishFlatWhite(d);
      await d.page.getByRole("checkbox", { name: /^Grind/ }).tap();
    },
    marks: { tabs: group("What to show"), changes: role("checkbox"), save: button("Save") },
  },
  "sheet-changes": {
    begin: shelf,
    go: async (d) => {
      await flatWhite(d);
      await finishFlatWhite(d);
      await d.press("Changes?", "More grind");
    },
  },
  "summary-rated": {
    begin: (decaid) => (shelf(decaid), visualizer(decaid)),
    go: async (d) => {
      await huila(d);
      await espresso(d);
      await d.press("4 stars", "Sour");
      await d.type("Notes", "Sweet, cocoa");
      await passUntil(d, "Uploading to Visualizer");
      d.decaid.plugins.service.state.visualizer.lastUpload = "shot-1";
      await passUntil(d, "Uploaded to Visualizer");
    },
    marks: { tips: button("Tips!"), visualizer: text("Uploaded to Visualizer") },
  },
  "summary-tips": {
    begin: shelf,
    go: async (d) => {
      await huila(d);
      await espresso(d);
      await d.press("4 stars", "Sour", "Tips!");
      await d.pass(1);
    },
  },
  "summary-learn": {
    go: async (d) => {
      await calibrateReady(d);
      await steam(d, 21);
      d.at("steam");
      await d.untilText("What was the highest temperature?");
      await d.press("Save");
      for (const drink of [1, 2, 3]) {
        await d.pass(3);
        await steam(d, 25);
        d.at("steam");
        await d.untilText("Finish");
        await d.press("Finish");
        await d.untilText("Next drink");
        if (drink < 3) await d.press("Next drink", "Next: Milk");
      }
      await d.pass(1);
    },
    marks: { offer: role("region", "Another time?") },
  },
  "summary-americano": {
    begin: shelf,
    go: async (d) => {
      await toWater(d);
      d.at("hotWater");
      await d.untilText("Next drink");
      await d.pass(2);
    },
  },
  // --- Earlier drinks
  earlier: {
    begin: drinksBefore,
    go: async (d) => {
      await huila(d);
      await d.press("Earlier drinks");
      await d.pass(2);
    },
    marks: {
      coffee: button(/^Coffee:/),
      drinks: button(/^Flat White/),
      stars: group("Rating"),
      chart,
      close: button("Close"),
      again: button("Make it again"),
    },
  },
  "earlier-shot": {
    begin: drinksBefore,
    go: async (d) => {
      await huila(d);
      await d.press("Earlier drinks", /^Huila/);
      await d.pass(2);
    },
  },
  "earlier-coffee": {
    begin: shelf,
    go: async (d) => {
      await huila(d);
      await d.press("Coffee", "Shots", /^Open/);
      await d.pass(2);
    },
  },
  // --- The other tabs
  "tab-brew": {
    begin: shelf,
    go: async (d) => {
      await huila(d);
      await espresso(d);
      await d.press("Next drink", "Brew");
      await d.put(0);
    },
    marks: {
      profile: button(/^Profile:/),
      "last shot": chart,
      numbers: (within) => group(/^(Dose|Grind|Yield|Temperature)$/)(within).locator(".."),
      "what to tap": toTap,
    },
  },
  "tab-steam": { go: (d) => tab(d, "Steam") },
  "tab-steam-changed": {
    go: async (d) => {
      await tab(d, "Steam");
      await d.press(/^Time: /, "More time", /^Time: /, /^Flow: /, "Less flow", /^Flow: /);
      await d.pass(1);
    },
    marks: { save: button("Save"), "what's changed": button(/^Time: /) },
  },
  "tab-steam-drink": {
    begin: shelf,
    go: async (d) => {
      await flatWhite(d);
      await d.press("Steam");
      await d.pass(1);
    },
    marks: { "which drink": text("Flat White, Whole Milk") },
  },
  "tab-steam-steaming": {
    go: async (d) => {
      await tab(d, "Steam");
      await steam(d, 11);
    },
  },
  "tab-water": {
    go: (d) => tab(d, "Hot Water"),
    marks: {
      teas: group("Tea"),
      mug: button(/^Mug:/),
      temperature: dial("Temperature"),
      amount: dial("Water"),
      steep: dial("Steep"),
      leaf: text("1 tea bag"),
      "all settings": button("All settings"),
    },
  },
  "tab-water-plain": {
    go: async (d) => {
      await tab(d, "Hot Water");
      await d.press("Just Water");
      await d.pass(1);
    },
  },
  "tab-water-changed": {
    go: async (d) => {
      await tab(d, "Hot Water");
      await d.press("Less temperature", "More water");
      await d.pass(1);
    },
    marks: { "save as a mug": button("Save as a mug"), save: button("Save to Green Tea") },
  },
  "tab-water-settings": {
    go: async (d) => {
      await tab(d, "Hot Water");
      await d.press("All settings");
    },
    marks: {
      "kind of leaf": around(button("Loose")),
      "one bag": group("One bag makes up to"),
      "room for milk": role("switch"),
    },
  },
  "tab-water-loose": {
    go: async (d) => {
      await tab(d, "Hot Water");
      await d.press("All settings", "Loose", "Save to Green Tea", "Done");
      await d.pass(1);
      await d.put(2.1);
    },
  },
  "tab-water-pouring": {
    go: async (d) => {
      await tab(d, "Hot Water");
      await d.put(PITCHER);
      d.at("hotWater");
      await d.until(() => text(/^4\.\doz$/)(d.page).isVisible());
    },
  },
  "tab-water-part": {
    go: async (d) => {
      await tab(d, "Hot Water");
      await d.put(PITCHER);
      d.at("hotWater");
      await d.until(() => text(/^4\.\doz$/)(d.page).isVisible());
      d.at("hotWater");
      await d.untilText("New mug");
    },
    marks: { "to go": text(/to go$/), choices: all(button("That's enough"), button("New mug")) },
  },
  "tab-water-steeping": {
    go: async (d) => {
      await tab(d, "Hot Water");
      await tea(d);
      await d.pass(41);
    },
    marks: { out: button("Take it out now"), another: button("Make another") },
  },
  "tab-water-two-timers": {
    go: async (d) => {
      await tab(d, "Hot Water");
      await tea(d);
      await d.press("Make another", "Black Tea");
      await d.put(0);
      await tea(d);
      await d.pass(3);
    },
  },
  "sheet-mug": {
    go: async (d) => {
      await tab(d, "Hot Water");
      await d.press("Mug: 8oz. Change");
    },
    marks: {
      mug: inSheet(button(/^Short/)),
      add: button("Add a mug"),
    },
  },
  "sheet-mug-add": {
    go: async (d) => {
      await tab(d, "Hot Water");
      await d.press("Mug: 8oz. Change", "Add a mug");
      await d.put(414);
    },
    marks: { amount: inSheet(group("Water to pour")), measure: inSheet(around(text(/^On the scale/))) },
  },
  "sheet-tea-add": {
    go: async (d) => {
      await tab(d, "Hot Water");
      await d.press("Add a tea");
      await d.type("Name", "Sencha");
    },
  },
  "tab-clean": { go: (d) => tab(d, "Clean"), marks: { jobs: group("Cleaning"), "what to tap": toTap } },
  "tab-clean-flushing": {
    go: async (d) => {
      await tab(d, "Clean");
      d.at("flush");
      await d.until(() => text("4s")(d.page).isVisible());
    },
  },
  "tab-clean-step": {
    go: cleaning,
    marks: {
      steps: first(role("list")),
      detergent: role("switch", "Detergent"),
      "what to do": text(/^Put the blind basket/),
      remind: button("Mark as done"),
      next: button("Next: Run"),
    },
  },
  "tab-clean-no-detergent": {
    go: async (d) => {
      await cleaning(d);
      await d.page.getByRole("switch", { name: "Detergent" }).tap();
    },
  },
  "tab-clean-run": { go: cleaningRun },
  "tab-clean-running": {
    go: async (d) => {
      await cleaningRun(d);
      d.at("espresso");
      await d.until(() => text("9s")(d.page).isVisible());
    },
  },
  "tab-clean-rinse": {
    go: async (d) => {
      await cleaningRun(d);
      d.at("espresso");
      await d.untilText("Next: Water Only");
      await d.untilStatus("Ready");
    },
    marks: { skip: button("Skip rinse"), next: button("Next: Water Only") },
  },
  "tab-clean-done": {
    go: async (d) => {
      await cleaning(d);
      await d.page.getByRole("switch", { name: "Detergent" }).tap();
      await d.press("Next: Run");
      await d.pass(2);
      d.at("espresso");
      await d.untilStatus("Cleaning");
      await d.untilStatus("Ready");
      await d.pass(2);
    },
  },
  "tab-coffee": {
    begin: shelf,
    go: async (d) => {
      await huila(d);
      await d.press("Coffee");
      await d.pass(2);
    },
    marks: {
      coffees: button(/^Northside Huila|^Northside Decaf|^Harbor Kieni/),
      "in use": text("In use"),
      "about it": all(role("heading", "Huila"), text("Cherry, caramel, cocoa")),
      recipe: around(text(/^18g at 2.4, 36g out/)),
      views: group("Show"),
      bag: around(button("Finished")),
      tracking: role("switch", "Keep track of bags"),
      usual: button("Make it my usual"),
      add: button("Add a coffee"),
    },
  },
  "bag-pictures": {
    begin: pictured(),
    go: async (d) => {
      await huila(d);
      await d.press("Coffee");
      await d.pass(2);
    },
  },
  "bag-pictures-choose": {
    begin: pictured("Decaf"),
    go: async (d) => {
      await huila(d);
      await d.press(/^Coffee:/);
    },
  },
  "bag-picture-add": {
    begin: pictured("Huila"),
    go: async (d) => {
      await huila(d);
      await d.press("Coffee");
      await d.pass(2);
    },
  },
  "sheet-bag-picture": {
    begin: pictured(),
    go: async (d) => {
      await huila(d);
      await d.press("Coffee", "Change picture");
    },
  },
  "sheet-web-search": {
    begin: pictured(),
    go: async (d) => {
      await connectGoogle(d);
      for (const name of ["Google is connected", "Scan bag", "Add a coffee"])
        await d.page
          .getByRole("dialog", { name })
          .getByRole("button", { name: /^Close/ })
          .tap();
      await d.press("Drinks");
      await huila(d);
      await d.press("Coffee", "Change picture");
      // A made-up shop has a photo of a made-up bag.
      const body = Buffer.from(await d.page.evaluate<string>(BAG_PHOTO), "base64");
      const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
      const photos = [1, 2, 3].map((each) => ({ src: `https://northside.example/${each}.png` }));
      await d.page.route("https://northside.example/**", (route) =>
        route.request().url().includes("products.json")
          ? route.fulfill({ headers, json: { products: [{ title: "Huila", images: photos }] } })
          : route.fulfill({ headers, contentType: "image/png", body }),
      );
      const text = '{"shops": ["https://northside.example"]}';
      await d.page.route("https://generativelanguage.googleapis.com/**", (route) =>
        route.fulfill({ headers, json: { steps: [{ type: "model_output", content: [{ type: "text", text }] }] } }),
      );
      await d.press("Web search");
      await d.untilText("1 of 3, from northside.example");
    },
  },
  "sheet-remove-pictures": {
    begin: pictured(),
    go: async (d) => {
      await settings(d, "Display");
      await d.press("Remove all");
    },
  },
  "sheet-coffee-edit-picture": {
    begin: pictured(),
    go: async (d) => {
      await huila(d);
      await d.press("Coffee", "Edit");
    },
  },
  "part-swatches": {
    begin: pictured(),
    go: async (d) => {
      await huila(d);
      await d.press("Coffee", "Change picture");
    },
    crop: inSheet(group("Color")),
  },
  "sheet-coffee-sort": {
    begin: manyCoffees,
    go: sortCoffees,
    marks: {
      sort: inSheet(group("Sort by")),
      stock: inSheet(group("In stock")),
      count: inSheet(button(/^Light/)),
      none: inSheet(button(/^Dark/)),
    },
  },
  "tab-coffee-sorted": {
    begin: manyCoffees,
    go: async (d) => {
      await sortCoffees(d);
      await d.press(/^Show/);
    },
    marks: { button: button(/^\d of \d+ coffees/), clear: button("Clear filters"), why: text(/^5 stars from/) },
  },
  "tab-coffee-shots": {
    begin: shelf,
    go: async (d) => {
      await huila(d);
      await d.press("Coffee", "Shots");
      await d.pass(2);
    },
    marks: {
      "what changed": css("td[data-changed]"),
      "good rating": css('[data-stars="4"]'),
      "weak rating": css('[data-stars="2"]'),
    },
  },
  "tab-coffee-undo": {
    begin: shelf,
    go: async (d) => {
      await huila(d);
      await d.press("Coffee", "Finished");
      await d.untilText("Undo");
    },
    marks: {
      undo: around(button("Undo")),
      "no bag": (within) => text("No open bag")(within.getByRole("region", { name: "Huila" })),
    },
  },
  "sheet-bag-new": {
    begin: shelf,
    go: async (d) => {
      await huila(d);
      await d.press("Coffee", "New bag");
    },
    marks: {
      "roast date": (within) => within.getByLabel("Roasted on, if you know"),
      "old bag": inSheet(text(/^The old bag/)),
    },
  },
  "sheet-coffee-add": {
    begin: shelf,
    go: async (d) => {
      await tab(d, "Coffee");
      await d.press("Add a coffee");
      await d.type("Roaster", "Harbor");
      await d.type("Name", "Gedeb");
    },
  },
  "sheet-coffee-same": {
    begin: shelf,
    go: async (d) => {
      await tab(d, "Coffee");
      await d.press("Add a coffee");
      await d.type("Roaster", "Northside Coffee Co");
      await d.type("Name", "Gedeb");
      await d.page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).tap();
    },
  },
  "sheet-scan": {
    begin: shelf,
    go: async (d) => {
      // The code has a random part, and the picture shouldn't change each time it's taken.
      await d.page.evaluate(() => (crypto.getRandomValues = (all) => all));
      await tab(d, "Coffee");
      await d.press("Add a coffee");
      await d.press("Scan bag");
    },
  },
  "sheet-scan-check": {
    begin: shelf,
    go: async (d) => {
      await tab(d, "Coffee");
      await d.press("Add a coffee");
      await d.press("Scan bag");
      await d.press("Open link on tablet");
      // Not with `type`: the field is gone as soon as it has the answer.
      await d.page.getByLabel("The AI's answer").fill(JSON.stringify(SCANNED));
    },
  },
  "sheet-connect": {
    begin: shelf,
    go: async (d) => {
      await tab(d, "Coffee");
      await d.press("Add a coffee");
      await d.press("Scan bag");
      await d.press("Set up automatic scanning");
    },
  },
  "sheet-connected": {
    begin: shelf,
    go: connectGoogle,
  },
  camera: {
    begin: shelf,
    go: async (d) => {
      await connectGoogle(d);
      await d.page.evaluate(SHOW_BAG);
      await d.page.getByRole("dialog").last().getByRole("button", { name: "Scan bag" }).tap();
      await d.untilText("Tap anywhere to take the photo");
      // What the video shows is a few frames behind.
      await d.page.evaluate(SHOWN);
    },
  },
  "sheet-photo": {
    begin: shelf,
    go: async (d) => {
      await connectGoogle(d);
      await d.page.getByRole("dialog").last().getByRole("button", { name: "Scan bag" }).tap();
    },
  },
  "sheet-coffee-edit": {
    begin: shelf,
    go: async (d) => {
      await huila(d);
      await d.press("Coffee", "Edit");
    },
  },
  // --- Other apps
  "import-offer": {
    begin: (decaid) => (shelf(decaid), recipes(decaid)),
    go: huila,
    marks: { offer: around(text(/recipes from other apps/)) },
  },
  import: {
    begin: (decaid) => (shelf(decaid), recipes(decaid)),
    go: async (d) => {
      await huila(d);
      await d.press("See recipes");
      for (const name of ["Morning Flat White", "Kona Espresso"]) await d.page.getByRole("checkbox", { name }).tap();
    },
    marks: {
      pick: inSheet(role("checkbox", /^Morning/)),
      drink: inSheet(button(/^Drink for Morning/)),
      "which drink": inSheet(button(/^Drink for Black Apple/)),
      taken: inSheet(text(/already gets/)),
      add: inSheet(button("Add 2")),
    },
  },
  "changed-elsewhere": { begin: shelf, go: changedElsewhere, marks: { strip: around(text(/^Another app changed/)) } },
  "changed-elsewhere-compare": {
    begin: shelf,
    go: async (d) => {
      await changedElsewhere(d);
      await d.press("See changes");
    },
    marks: {
      sides: inSheet(all(button("Use Ritual's"), button("Use the other app's"))),
      "not now": inSheet(button("Not now")),
    },
  },
  // --- Settings, sleep and the first time
  "settings-display": { go: (d) => settings(d, "Display") },
  "settings-brewing": {
    begin: (decaid) => (shelf(decaid), recipes(decaid)),
    go: async (d) => {
      await huila(d);
      await d.press("Settings", "Brewing");
      await d.pass(1);
    },
  },
  "settings-milk": { go: (d) => settings(d, "Milk and Steam") },
  "settings-water": {
    begin: ({ store }) => {
      store.service.state.kept.ritual = {
        waterUse: {
          espresso: measured(2, 54),
          steam: measured(1, 20),
          hotWater: measured(3, 150),
          flush: measured(1, 3),
        },
        drinks: { lately: ["flatWhite", "espresso", "americano"] },
      };
    },
    go: (d) => settings(d, "Water"),
    marks: {
      "warn at": group("Warn at"),
      "block at": group("Block at"),
      "fill at": group("Fill for the morning at"),
      learned: css("li"),
    },
  },
  "settings-sleep": {
    go: async (d) => {
      await settings(d, "Sleep and Wake");
      await d.press("Add a wake-up time", "Save");
      await d.pass(1);
    },
  },
  "settings-screensaver": { go: (d) => settings(d, "Screensaver") },
  "settings-ai": {
    begin: shelf,
    go: async (d) => {
      await connectGoogle(d);
      await d.page.reload();
      await settings(d, "AI");
    },
  },
  "settings-totals": { begin: manyShots, go: (d) => settings(d, "Totals") },
  "settings-maintenance": {
    begin: manyShots,
    go: async (d) => {
      await settings(d, "Totals");
      await d.press("Maintenance");
      await d.untilText("Forward Flush");
    },
  },
  "settings-plugins": {
    go: async (d) => {
      await settings(d, "Plugins");
      await d.page.getByRole("button", { name: /^Visualizer/ }).tap();
      await d.pass(1);
    },
  },
  "settings-system": {
    begin: ({ machine, settings: { service } }) => {
      machine.service.state.newFirmware = { version: "1360", notes: "Better steam at low flow." };
      Object.assign(service.others, { chargingMode: "balanced" });
    },
    go: (d) => settings(d, "System"),
  },
  "water-before-sleep": {
    begin: lowWater,
    go: async (d) => {
      await open(d);
      await d.pass(3 * 60);
      await d.untilText("Water will be low at next wake");
    },
  },
  "asleep-water": {
    begin: lowWater,
    go: async (d) => {
      await open(d);
      await d.press("Put the machine to sleep");
      await d.untilText("Water will be low at next wake");
    },
  },
  "asleep-water-no-clock": {
    begin: (decaid) => {
      lowWater(decaid);
      decaid.store.service.state.kept.ritual = { screensaver: { shows: "black", layout: "picture" } };
    },
    go: async (d) => {
      await open(d);
      await d.press("Put the machine to sleep");
      await d.untilText("Water will be low at next wake");
    },
  },
  "water-after-wake": {
    begin: lowWater,
    go: async (d) => {
      await open(d);
      await d.press("Put the machine to sleep");
      await d.until(() => d.page.getByRole("main", { name: "Asleep" }).isVisible());
      d.decaid.machine.service.stop();
      await d.untilText("Water is low");
    },
  },
  "asleep-low": {
    begin: widgets("low"),
    go: goToSleep,
  },
  "asleep-corners": {
    begin: widgets("corners"),
    go: goToSleep,
  },
  "settings-widgets": {
    begin: widgets("corners"),
    go: async (d) => {
      await settings(d, "Screensaver");
      await d.page.getByRole("combobox", { name: "Bottom right" }).scrollIntoViewIfNeeded();
    },
  },
  asleep: {
    go: async (d) => {
      await open(d);
      await d.press("Put the machine to sleep");
      await d.until(() => d.page.getByRole("main", { name: "Asleep" }).isVisible());
      await d.page.getByRole("main", { name: "Asleep" }).tap({ position: { x: 300, y: 100 } });
      await d.untilText("Just open Ritual");
    },
    marks: { choice: all(button("Wake the machine"), button("Just open Ritual")) },
  },
  welcome: {
    isNew: true,
    begin: ({ settings: { service } }) =>
      Object.assign(service.state, { gatewayMode: "disabled", blockOnNoScale: false }),
    go: (d) => d.untilText("Welcome to Ritual"),
    marks: { needs: role("region") },
  },
  // --- Parts that are used on many screens
  "part-band": {
    begin: shelf,
    go: async (d) => {
      await setup("Espresso")(d);
      await d.put(12.4);
    },
    crop: css("[data-filling]"),
  },
  "part-values": {
    begin: shelf,
    go: async (d) => {
      await setup("Espresso")(d);
      await d.press(/^Temperature:/, "More temperature");
      await d.pass(1);
    },
    crop: all(button(/^Temperature:/), role("dialog", "Temperature")),
  },
  "part-grind": {
    begin: shelf,
    go: async (d) => {
      await setup("Espresso")(d);
      await d.type("Grind", "2.2");
      await d.pass(1);
    },
    crop: group("Grind"),
  },
  "part-dial": {
    go: async (d) => {
      await tab(d, "Hot Water");
      await d.press("More temperature");
      await d.press("Less temperature");
      await d.pass(1);
    },
    crop: around(role("slider", "Temperature")),
  },
  "part-was": {
    go: async (d) => {
      await tab(d, "Hot Water");
      await d.press("More temperature");
      await d.pass(1);
    },
    crop: group("Temperature"),
  },
  "part-choices": { begin: shelf, go: setup("Flat White"), crop: button(/^(Drink|Style|Coffee|Profile|Milk):/) },
  "part-row": { go: (d) => tab(d, "Clean"), crop: group("Cleaning") },
  "part-steps": {
    begin: shelf,
    go: async (d) => {
      await setup("Flat White")(d);
      await d.put(18);
      await toBrew(d);
    },
    crop: first(role("list")),
  },
  "part-next": { go: open, crop: button("Next: Brew") },
  "part-tap": {
    go: async (d) => {
      await open(d);
      await toBrew(d);
    },
    crop: toTap,
  },
  "part-stop": {
    go: async (d) => {
      await open(d);
      await toBrew(d);
      await pour(d, 5);
    },
    crop: button("Stop"),
  },
  "part-in-the-way": {
    begin: ({ scale }) => (scale.service.state.connected = false),
    go: async (d) => {
      await d.untilStatus("Scale unavailable");
      await d.press("Next: Brew");
      await d.pass(1);
    },
    crop: (within) => around(text("Scale unavailable"))(within.locator("main")),
  },
  "part-pitcher": { begin: shelf, go: steamed, crop: around(role("list", "In the pitcher")) },
  "part-switch": { go: (d) => settings(d, "Brewing"), crop: around(role("switch", "Stop if the scale is lost")) },
  "part-segments": { begin: shelf, go: (d) => tab(d, "Coffee"), crop: group("Show") },
  "part-message": {
    begin: shelf,
    go: async (d) => {
      await huila(d);
      await espresso(d);
      await d.press("Next drink");
      await d.chooseDrink("Flat White");
      await d.pass(1);
    },
    crop: all(text(/^You just pulled/), button("Convert last shot")),
  },
  "part-strip": {
    begin: shelf,
    go: async (d) => {
      await huila(d);
      await espresso(d);
      await d.press("Next drink");
      await d.pass(1);
    },
    crop: around(text(/^Rate the last Espresso/)),
  },
  "part-numbers": {
    begin: shelf,
    go: async (d) => {
      await huila(d);
      await espresso(d);
    },
    crop: role("region", "Espresso"),
  },
  "part-stars": {
    begin: shelf,
    go: async (d) => {
      await huila(d);
      await espresso(d);
      await d.press("3 stars");
    },
    crop: group("Rating"),
  },
} satisfies Record<string, Screen>;

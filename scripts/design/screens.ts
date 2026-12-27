import type { Drive } from "./drive.ts";

/**
 * One picture in the design guide: how to get the prototype there, and what to point at.
 *
 * `marks` name parts of the screen by a CSS selector. The guide writes about each by its name, and the numbers on the
 * picture are placed where the parts really are.
 */
export interface Screen {
  go: (d: Drive) => Promise<void>;
  marks?: Record<string, string>;
  /** Show only this part of the screen, with some room around it. */
  crop?: string;
}

// --- Ways to get somewhere, shared by many pictures

const toBrew = (d: Drive) => d.tap("next");

/** Herbal Tea, and then Green Tea, which is ready first. */
const twoTeas = async (d: Drive): Promise<void> => {
  await d.tap("tab:water", "tea:3", "tap:water");
  await d.until('[data-a="steeped:0"]');
  await d.tap("nopeek", "tea:1", "tap:water");
  await d.until('[data-a="steeped:1"]');
};

const toMilk = async (d: Drive) => {
  await toBrew(d);
  await d.tap("tap:brew");
  await d.until('[data-a="skip"]');
};

const weighMilk = async (d: Drive, times: "1.02" | "1.15" = "1.02") => {
  await d.tap(`milk:${times}`);
  await d.until('[data-a="reweigh"]');
};

const steamed = async (d: Drive) => {
  await d.tap("tap:steam");
  await d.until('[data-a="another"]');
  await d.run(1000);
};

const finishFlatWhite = async (d: Drive) => {
  await toMilk(d);
  await weighMilk(d);
  await steamed(d);
};

const espresso = async (d: Drive) => {
  await d.tap("drink:0", "next", "tap:brew");
  await d.until('[data-a="another"]');
  await d.run(1000);
};

const stopShotEarly = async (d: Drive) => {
  await toBrew(d);
  await d.tap("tap:brew");
  await d.run(6000);
  await d.tap("stop");
  await d.until('[data-a="again"]');
  await d.run(1000);
};

const calibrating = async (d: Drive) => {
  await d.tap("milks", "edititem:0", "calib");
};

const calibratedTo = async (d: Drive, step: "milk" | "steam" | "going" | "temperature") => {
  await calibrating(d);
  await d.tap("milk:pitcher", "calnext", "milk:1.02");
  await d.run(2500);
  if (step === "milk") return;
  await d.tap("calnext");
  if (step === "steam") return;
  await d.tap("tap:steam");
  await d.run(step === "going" ? 8000 : 10_500);
  if (step === "temperature") await d.tap("calstop");
};

const TRIO = ".mid.trio";
const ROW = (row: 1 | 2) => `.two .row:nth-child(${row})`;

export const screens = {
  // --- The parts that every screen has

  shell: {
    go: async () => {},
    marks: {
      "side tabs": 'nav button[data-a="tab:brew"]',
      "open tab": "nav button[aria-current]",
      "top bar": ".isle",
      sleep: "header > button",
      guide: 'header [data-a="guide"]',
      theme: 'header [data-a="theme"]',
      drinks: ".menu",
      path: ".path",
      "main button": "button.act",
    },
  },
  "bar-ready": { go: async () => {}, crop: "header" },
  "bar-milk": {
    go: async (d) => {
      await toMilk(d);
      await weighMilk(d);
      await d.tap("pitcher:lift");
      await d.run(1500);
    },
    crop: "header",
  },
  "bar-heating": { go: (d) => d.tap("sim:heat"), crop: "header" },
  "bar-low": { go: (d) => d.tap("sim:low"), crop: "header" },
  "water-short": {
    go: (d) => d.tap("sim:short"),
    marks: { "what to do": ".act.block", level: ".isle .sc" },
  },
  "water-settings": {
    go: (d) => d.tap("waterset"),
    marks: { "warn at": ".wline:nth-of-type(1)", "block at": ".wline:nth-of-type(2)", learned: ".wuse" },
  },
  "bar-empty": { go: (d) => d.tap("sim:dry"), crop: "header" },
  "bar-low-both": { go: (d) => d.tap("tab:steam", "sim:low", "sim:flat"), crop: "header" },
  "bar-heating-both": { go: (d) => d.tap("sim:heat", "sim:low", "sim:flat"), crop: "header" },
  "bar-lost": { go: (d) => d.tap("sim:lost"), crop: "header" },
  "bar-timer": {
    go: async (d) => {
      await d.tap("tab:water", "tap:water");
      await d.until('[data-a="steeped:0"]');
      await d.tap("tab:home");
    },
    crop: "header",
  },
  "bar-tea-ready": {
    go: async (d) => {
      await d.tap("tab:water", "tap:water");
      await d.until('[data-a="steeped:0"]');
      await d.tap("tab:home");
      await d.until("text=Tea ready");
    },
    crop: "header",
  },
  "bar-battery": { go: (d) => d.tap("tab:steam", "sim:flat"), crop: "header" },
  "bar-battery-milk": {
    go: async (d) => {
      await toMilk(d);
      await d.tap("sim:flat");
    },
    crop: "header",
  },
  "bar-tea-warnings": {
    go: async (d) => {
      await twoTeas(d);
      await d.until("text=Tea ready");
      await d.tap("sim:heat", "sim:low", "sim:flat");
    },
    crop: "header",
  },
  "bar-lost-heating": { go: (d) => d.tap("sim:heat", "sim:lost"), crop: "header" },
  "details-teas": {
    go: async (d) => {
      await twoTeas(d);
      await d.until("text=Tea ready");
      await d.tap("tab:home", "info");
    },
    marks: { ready: ".tea.up", steeping: ".tea:not(.up)", out: '.drop [data-a^="steeped"]' },
  },
  "details-thermometer": {
    go: (d) => d.tap("sim:probeoff", "info"),
    marks: { sensor: ".dev:nth-child(3)" },
  },
  details: {
    go: (d) => d.tap("sim:probe", "info"),
    marks: {
      bar: ".isle",
      machine: ".dev:nth-child(1)",
      scale: ".dev:nth-child(2)",
      battery: ".dev .lvl",
      sensor: ".dev:nth-child(3)",
      versions: ".drop p",
    },
  },
  "details-battery": { go: (d) => d.tap("sim:flat", "info"), marks: { "low battery": ".dev .lvl" } },
  "details-no-scale": { go: (d) => d.tap("sim:lost", "info"), marks: { scale: ".dev:nth-child(2)" } },
  "details-not-found": {
    go: async (d) => {
      await d.tap("sim:flat", "sim:lost", "sim:off", "info", "found");
      await d.until("text=Not found");
    },
    marks: { scale: ".dev:nth-child(2)" },
  },
  "bar-guiding": { go: (d) => d.tap("guide"), crop: "header" },

  // --- Setup

  setup: {
    go: async () => {},
    marks: {
      dose: `${TRIO} .ringed .dial, ${TRIO} .ringed > svg`,
      zero: '[data-a="zero"]',
      "dose buttons": `${TRIO} > div:nth-child(1) .under .pm`,
      coffee: '[data-a="beans"]',
      milk: '[data-a="milks"]',
      grind: `${TRIO} > div:nth-child(3) .grindrow .pm`,
      grinder: ".gpill",
      words: ".words .wt",
      next: '[data-a="next"]',
    },
  },
  "setup-weighing": {
    go: async (d) => {
      await d.tap("dosing");
      await d.run(1200);
    },
    marks: { ring: `${TRIO} .ringed` },
  },
  "setup-changed": {
    go: (d) => d.tap("more:dose", "less:grind"),
    marks: { "what changed": ".words .wt", reset: ".words .wr .pill" },
  },
  "setup-turn-grinder": {
    go: (d) => d.tap("beans", "useitem:2"),
    marks: { "the new grind": `${TRIO} > div:nth-child(3) .grindrow .val`, "what to do": ".words .wt" },
  },
  "setup-last-taste": {
    go: async (d) => {
      await espresso(d);
      await d.tap("star:3", "tag:Sour", "another");
    },
    marks: { "what may help": ".words .wt" },
  },
  "setup-low-bag": {
    go: (d) => d.tap("tab:coffee", "cof:1", "usecof"),
    marks: { "low bag": ".words .wt", "new bag": '[data-a="newbag"]' },
  },
  "setup-another-grinder": {
    go: (d) => d.tap("grinders", "togrinder:1"),
    marks: { "only a guess": ".words .wt", grinder: ".gpill" },
  },
  "setup-use-last-shot": {
    go: async (d) => {
      await espresso(d);
      await d.tap("star:4", "drink:1");
    },
    marks: { "use the last shot": '[data-a="spare"]' },
  },
  "setup-smart-grinder": {
    go: (d) => d.tap("sim:grinder"),
    marks: { "grind now": '[data-a="grindnow"]' },
  },
  "setup-two-people": {
    go: (d) => d.tap("sim:shared"),
    marks: { person: '[data-a="people"]' },
  },
  "setup-look-back": {
    go: async (d) => {
      await toMilk(d);
      await d.tap("step:Grind");
    },
    marks: {
      "plain numbers": `${TRIO} > div:nth-child(1)`,
      "locked coffee": '[data-a="beans"]',
      "open milk": '[data-a="milks"]',
      "back to milk": '[data-a="back"]',
    },
  },
  "setup-rate-last": {
    go: async (d) => {
      await finishFlatWhite(d);
      await d.tap("idle");
    },
    marks: { "rate the last one": ".strip" },
  },
  "setup-chocolate": {
    go: (d) => d.tap("drink:5"),
    marks: {
      chocolate: `${TRIO} .ringed`,
      "chocolate buttons": `${TRIO} > div:nth-child(1) .under .pm`,
      "milk amount": `${TRIO} > div:nth-child(3) .grindrow`,
    },
  },
  "setup-guided": {
    go: (d) => d.tap("guide"),
    marks: { "what to do": ".how", "end guiding": '[data-a="unguide"]' },
  },

  // --- Choosing

  "sheet-coffee": {
    go: (d) => d.tap("beans"),
    marks: {
      coffee: ".milk:nth-child(1) .r2",
      "what's left": ".milk:nth-child(1) button > span:last-child",
      manage: '[data-a="allcof"]',
    },
  },
  "sheet-milk": {
    go: (d) => d.tap("milks"),
    marks: {
      milk: ".milk:nth-child(1) .r2",
      "steam time": ".milk:nth-child(1) button > span:last-child",
      edit: '[data-a="edititem:0"]',
      add: '[data-a="additem"]',
    },
  },
  "sheet-milk-edit": {
    go: (d) => d.tap("milks", "edititem:2"),
    marks: {
      name: "#formname",
      temperature: '.sheet .pm:has([data-a="hotter"])',
      calibration: ".calrow",
      usual: '[data-a="makeusual"]',
      remove: '[data-a="dropitem"]',
    },
  },
  "sheet-milk-add": {
    go: (d) => d.tap("milks", "additem", "called:Barista Oat", "like:2"),
    marks: { "common names": ".sheet .chips", "start from": ".sheet .menu", temperature: ".sheet .pm" },
  },
  "sheet-grinder": { go: (d) => d.tap("grinders") },
  "sheet-person": { go: (d) => d.tap("sim:shared", "people") },
  "sheet-changed": {
    go: (d) => d.tap("less:grind", "more:dose", "next", "more:temp", "recipe"),
    marks: { changes: ".sheet ul", choices: ".sheet footer" },
  },
  "sheet-start-over": {
    go: async (d) => {
      await toMilk(d);
      await d.tap("over");
      await d.run(500);
    },
  },

  // --- Brew

  brew: {
    go: toBrew,
    marks: {
      cup: `${TRIO} .ringed`,
      "what's loaded": ".tell",
      temperature: ".stack .sd:nth-child(1)",
      yield: ".stack .sd:nth-child(2)",
      words: ".words .wt",
      "what to tap": "div.act",
      "start over": '[data-a="over"]',
    },
  },
  "brew-not-weighed": { go: (d) => d.tap("step:Brew"), marks: { dose: `${TRIO} .ringed` } },
  "brew-changed": {
    go: async (d) => {
      await d.tap("less:grind", "next", "more:temp", "more:yield");
    },
    marks: {
      "what changed": ".words .wt",
      reset: ".words .wr .pill",
      "changed from the recipe": '[data-a="recipe"]',
    },
  },
  "brew-pouring": {
    go: async (d) => {
      await toBrew(d);
      await d.tap("tap:brew");
      await d.run(9000);
    },
    marks: {
      weight: ".reads > div:nth-child(1)",
      time: ".reads > div:nth-child(2)",
      "pressure and flow": ".reads > div:nth-child(4)",
      chart: "main svg[role=img]",
      stop: '[data-a="stop"]',
    },
  },
  "brew-pouring-rate": {
    go: async (d) => {
      await espresso(d);
      await d.tap("another", "next", "tap:brew");
      await d.run(5000);
    },
    marks: { "rate the last one": ".strip" },
  },
  "brew-settling": {
    go: async (d) => {
      await toBrew(d);
      await d.tap("tap:brew");
      await d.until("text=Settling");
    },
  },
  "brew-stopped": { go: stopShotEarly, marks: { again: '[data-a="again"]', anyway: '[data-a="anyway"]' } },
  "brew-spent": {
    go: async (d) => {
      await stopShotEarly(d);
      await d.tap("tap:brew");
    },
  },
  "brew-look-back": {
    go: async (d) => {
      await toMilk(d);
      await d.tap("step:Brew");
    },
    marks: { result: ".strip", chart: "main svg[role=img]", back: '[data-a="back"]' },
  },
  "brew-heating": {
    go: async (d) => {
      await toBrew(d);
      await d.tap("sim:heat");
    },
    marks: { "not ready": "div.act", warning: ".isle" },
  },
  "brew-no-scale": {
    go: async (d) => {
      await toBrew(d);
      await d.tap("sim:lost");
    },
    marks: { unavailable: `${TRIO} .ringed`, reconnect: '[data-a="found"]' },
  },
  "brew-guided": {
    go: (d) => d.tap("guide", "next"),
    marks: { "what to do": ".how" },
  },

  // --- Milk

  milk: {
    go: toMilk,
    marks: {
      "milk dial": `${ROW(1)} .dial`,
      "milk heading": `${ROW(1)} .head`,
      "milk target": `${ROW(1)} .pm`,
      "which milk": ".milkbtn",
      "time dial": `${ROW(2)} .dial`,
      "extra time": `${ROW(2)} .head`,
      "fit to milk": `${ROW(2)} .sw`,
      "all settings": '[data-a="adjust"]',
      "what to tap": "div.act",
      skip: '[data-a="skip"]',
    },
  },
  "milk-pitcher": {
    go: async (d) => {
      await toMilk(d);
      await d.tap("milk:pitcher");
    },
    marks: { question: `${ROW(1)} .head`, zero: '[data-a="tare"]' },
  },
  "milk-pouring": {
    go: async (d) => {
      await toMilk(d);
      await d.tap("milk:1.02");
      await d.run(2300);
    },
    marks: { "how much more": `${ROW(1)} .head` },
  },
  "milk-on-target": {
    go: async (d) => {
      await toMilk(d);
      await weighMilk(d);
    },
    marks: { "on target": `${ROW(1)} .head`, "weigh again": '[data-a="reweigh"]' },
  },
  "milk-fitted": {
    go: async (d) => {
      await toMilk(d);
      await weighMilk(d, "1.15");
    },
    marks: { over: `${ROW(1)} .head`, "fitted time": ".head.fitted", "usual time": `${ROW(2)} .dial` },
  },
  "milk-every-drink": {
    go: async (d) => {
      await toMilk(d);
      await d.tap("more:steamT", "more:steamT");
    },
    marks: { "which drinks": `${ROW(2)} .side > .line:last-child` },
  },
  "milk-one-drink": {
    go: async (d) => {
      await toMilk(d);
      await d.tap("more:steamT", "more:steamT", "only");
    },
    marks: { "which drinks": `${ROW(2)} .side > .line:last-child` },
  },
  "milk-lifted": {
    go: async (d) => {
      await toMilk(d);
      await weighMilk(d);
      await d.tap("pitcher:lift");
      await d.run(1500);
    },
    marks: {
      timer: ".waiting > div",
      "less and more": '[data-a="more:steamT"]',
      "what's in the pitcher": ".milkfor",
    },
  },
  "milk-settings": {
    go: async (d) => {
      await toMilk(d);
      await d.tap("adjust");
    },
    marks: { dials: ".mid", switches: ".rows", done: '[data-a="adjust"]' },
  },
  "milk-calibration-warning": {
    go: async (d) => {
      await calibratedTo(d, "temperature");
      await d.run(1000);
      await d.tap("calsave", "nolist");
      await toMilk(d);
      await d.tap("adjust", "more:steamF", "more:steamF");
    },
    marks: { warning: ".calslot" },
  },
  "milk-not-weighed": {
    go: async (d) => {
      await toMilk(d);
      await d.tap("adjust", "weigh", "adjust");
    },
  },
  "milk-no-scale": {
    go: async (d) => {
      await toMilk(d);
      await d.tap("sim:lost");
    },
    marks: { "no scale": `${ROW(1)} .head`, reconnect: '[data-a="found"]' },
  },
  steaming: {
    go: async (d) => {
      await toMilk(d);
      await weighMilk(d);
      await d.tap("tap:steam");
      await d.run(6000);
    },
    marks: { time: ".mid > div", "when it stops": ".mid + .dim", stop: '[data-a="stop"]' },
  },
  "steaming-on-time": {
    go: async (d) => {
      await toMilk(d);
      await weighMilk(d);
      await d.tap("tap:steam");
      await d.until("text=On time");
    },
  },
  "steaming-over": {
    go: async (d) => {
      await toMilk(d);
      await weighMilk(d);
      await d.tap("tap:steam");
      await d.until("text=3s over");
    },
  },
  "steaming-purge": {
    go: async (d) => {
      await toMilk(d);
      await weighMilk(d);
      await d.tap("tap:steam");
      await d.until("text=Purging the wand");
    },
  },
  "milk-stopped": {
    go: async (d) => {
      await toMilk(d);
      await weighMilk(d);
      await d.tap("tap:steam");
      await d.run(5000);
      await d.tap("stop");
      await d.until('[data-a="goon"]');
    },
    marks: { more: '[data-a="goon"]', finish: '[data-a="finish"]' },
  },
  "milk-guided": {
    go: async (d) => {
      await d.tap("guide");
      await toMilk(d);
    },
    marks: { milk: `${ROW(1)} .how`, steam: `${ROW(2)} .how` },
  },
  "steaming-guided": {
    go: async (d) => {
      await d.tap("guide");
      await toMilk(d);
      await weighMilk(d);
      await d.tap("tap:steam");
      await d.run(5000);
    },
  },

  // --- Water in a drink

  "water-step": {
    go: async (d) => {
      await d.tap("drink:4");
      await toMilk(d);
    },
    marks: { amount: ".mid .dial", settings: ".say", skip: '[data-a="skip"]' },
  },
  "water-step-settings": {
    go: async (d) => {
      await d.tap("drink:4");
      await toMilk(d);
      await d.tap("adjust");
    },
  },
  "water-step-pouring": {
    go: async (d) => {
      await d.tap("drink:4");
      await toMilk(d);
      await d.tap("tap:water");
      await d.run(5000);
    },
  },

  // --- Calibrating a milk

  "calibrate-pitcher": {
    go: async (d) => {
      await calibrating(d);
      await d.tap("milk:pitcher");
    },
  },
  "calibrate-milk": { go: (d) => calibratedTo(d, "milk"), marks: { "starting temperature": ".sheet .pm" } },
  "calibrate-ready": { go: (d) => calibratedTo(d, "steam") },
  "calibrate-steaming": { go: (d) => calibratedTo(d, "going"), marks: { stop: '[data-a="calstop"]' } },
  "calibrate-result": {
    go: (d) => calibratedTo(d, "temperature"),
    marks: { "highest temperature": ".calbig", "before and after": ".caltext", "other milks": ".sheet .sw" },
  },

  // --- Summary

  summary: {
    go: finishFlatWhite,
    marks: {
      numbers: ".sum .panel:nth-child(1)",
      stars: ".sum .stars",
      tastes: ".sum .chips",
      notes: "#notes",
      chart: "main svg[role=img]",
      another: '[data-a="another"]',
    },
  },
  "summary-rated": {
    go: async (d) => {
      await finishFlatWhite(d);
      await d.tap("star:3", "tag:Sour");
    },
    marks: { "what may help": ".sum .panel:nth-child(2) > p" },
  },
  "summary-save": {
    go: async (d) => {
      await d.tap("less:grind");
      await finishFlatWhite(d);
      await d.tap("star:5");
    },
    marks: { "save as my recipe": ".saverec" },
  },
  "summary-learn": {
    go: async (d) => {
      await toMilk(d);
      await weighMilk(d);
      await d.tap("twice", "tap:steam");
      await d.until("text=/[45]s to go/");
      await d.tap("stop");
      await d.until('[data-a="another"]');
      await d.run(1000);
    },
    marks: { offer: ".strip" },
  },
  "summary-espresso": { go: espresso },
  "summary-americano": {
    go: async (d) => {
      await d.tap("drink:4");
      await toMilk(d);
      await d.tap("tap:water");
      await d.until('[data-a="another"]');
      await d.run(1000);
    },
  },
  "summary-chocolate": {
    go: async (d) => {
      await d.tap("drink:5", "next");
      await weighMilk(d);
      await steamed(d);
    },
  },
  "summary-guided": {
    go: async (d) => {
      await d.tap("guide");
      await finishFlatWhite(d);
    },
    marks: { enjoy: ".sum .panel:nth-child(2)" },
  },

  // --- The Brew tab

  "tab-brew": {
    go: (d) => d.tap("tab:brew"),
    marks: { coffee: ".strip", "last shot": "main svg[role=img]", numbers: ".four", "what to tap": "div.act" },
  },
  "tab-brew-pouring": {
    go: async (d) => {
      await d.tap("tab:brew", "tap:brew");
      await d.run(9000);
    },
  },
  "tab-brew-next": {
    go: async (d) => {
      await d.tap("tab:brew", "tap:brew");
      await d.until("text=is next, in Drinks");
    },
    marks: { "what's next": ".strip" },
  },

  // --- The Steam tab

  "tab-steam": {
    go: async (d) => {
      await d.tap("drink:0", "tab:steam");
    },
    marks: { dials: ".mid", switches: ".rows", "what to tap": "div.act" },
  },
  "tab-steam-drink": {
    go: async (d) => {
      await toMilk(d);
      await d.tap("tab:steam");
    },
    marks: { "which drink": "h1" },
  },
  "tab-steam-steaming": {
    go: async (d) => {
      await d.tap("drink:0", "tab:steam", "tap:steam");
      await d.run(6000);
    },
  },

  // --- The Hot water tab

  "tab-water": {
    go: (d) => d.tap("tab:water"),
    marks: {
      drinks: ".menu.teas",
      mug: '[data-a="mugs"]',
      temperature: ".mid > div:nth-child(1)",
      amount: ".mid > div:nth-child(2)",
      steep: ".mid > div:nth-child(3)",
      leaf: ".foot3 .line",
      "all settings": '[data-a="adjust"]',
    },
  },
  "tab-water-plain": { go: (d) => d.tap("tab:water", "tea:0") },
  "tab-water-amount": {
    go: (d) => d.tap("tab:water", "more:fill", "more:fill"),
    marks: { "only this pour": ".mid > div:nth-child(2)", "save as a mug": '[data-a="keepmug"]' },
  },
  "tab-water-settings": {
    go: (d) => d.tap("tab:water", "adjust"),
    marks: { "kind of leaf": ".seg .menu", "one bag": ".say > .seg:nth-child(2)", "room for milk": ".sw" },
  },
  "tab-water-loose": {
    go: async (d) => {
      await d.tap("tab:water", "adjust", "leaf:2", "adjust", "dosing");
      await d.run(800);
    },
    marks: { "weigh the leaf": ".foot3 .line" },
  },
  "tab-water-pouring": {
    go: async (d) => {
      await d.tap("tab:water", "tap:water");
      await d.run(5000);
    },
  },
  "tab-water-part": {
    go: async (d) => {
      await d.tap("tab:water", "tap:water");
      await d.run(5000);
      await d.tap("stop");
      await d.run(1000);
    },
    marks: { "to go": ".say .head", choices: ".say .line" },
  },
  "tab-water-no-scale": {
    go: async (d) => {
      await d.tap("tab:water", "mugs", "mug:3", "sim:lost");
    },
    marks: { "no scale": ".foot3 > span:nth-child(1)" },
  },
  "tab-water-steeping": {
    go: async (d) => {
      await d.tap("tab:water", "tap:water");
      await d.until('[data-a="steeped:0"]');
      await d.run(3000);
    },
    marks: { timer: ".mid > div", out: '[data-a="steeped:0"]', another: '[data-a="nopeek"]' },
  },
  "tab-water-two-timers": {
    go: twoTeas,
  },
  "tab-water-guided": {
    go: (d) => d.tap("tab:water", "guide"),
    marks: { "what to do": ".how" },
  },
  "sheet-mug": {
    go: (d) => d.tap("tab:water", "mugs"),
    marks: {
      mug: ".milk:nth-child(2) .mugline",
      "water it gets": ".milk:nth-child(2) button > span:last-child",
      add: '[data-a="addmug"]',
      unit: ".sheet footer .menu",
    },
  },
  "sheet-mug-add": {
    go: async (d) => {
      await d.tap("tab:water", "mugs", "addmug", "shape:travel", "brim");
      await d.run(2600);
    },
    marks: { shapes: ".shapes", amount: ".sheet .pm", measure: ".sheet div.keep" },
  },
  "sheet-tea-add": { go: (d) => d.tap("tab:water", "tea:5", "like:1") },

  // --- The Clean tab

  "tab-clean": {
    go: (d) => d.tap("tab:clean"),
    marks: { jobs: ".menu.tall", dials: ".mid", "what to tap": "div.act" },
  },
  "tab-clean-flushing": {
    go: async (d) => {
      await d.tap("tab:clean", "tap:clean");
      await d.run(2000);
    },
  },
  "tab-clean-step": {
    go: (d) => d.tap("tab:clean", "job:1"),
    marks: { steps: ".path", "what to do": ".how", next: '[data-a="cnext"]' },
  },
  "tab-clean-run": { go: (d) => d.tap("tab:clean", "job:1", "cnext") },
  "tab-clean-running": {
    go: async (d) => {
      await d.tap("tab:clean", "job:1", "cnext", "tap:brew");
      await d.run(5000);
    },
  },
  "tab-clean-stopped": {
    go: async (d) => {
      await d.tap("tab:clean", "job:1", "cnext", "tap:brew");
      await d.run(4000);
      await d.tap("stop");
      await d.run(1000);
    },
  },
  "tab-clean-done": {
    go: async (d) => {
      await d.tap("tab:clean", "job:1", "cnext", "tap:brew");
      await d.until("text=Next: water only");
      await d.run(1000);
      await d.tap("cnext", "tap:brew");
      await d.until("text=Put the normal basket back");
    },
  },
  "brew-detergent": {
    go: async (d) => {
      await d.tap("tab:clean", "job:1", "cnext", "tap:brew");
      await d.run(4000);
      await d.tap("stop");
      await d.run(1000);
      await d.tap("tab:home");
    },
    marks: { "rinse first": "div.act" },
  },

  // --- The Coffee tab

  "tab-coffee": {
    go: (d) => d.tap("tab:coffee", "cof:2"),
    marks: {
      coffees: ".rowsc",
      "in use": ".rowsc em",
      "bag level": ".rowsc .bagbar",
      "about it": ".cofhead > div",
      recipe: ".cofone > .cofrow",
      views: ".cofone > .cofrow .menu",
      bags: ".cofscroll .cofrow:nth-child(1)",
      tracking: ".cofscroll .sw",
      usual: '[data-a="cofusual"]',
      "brew with it": '[data-a="usecof"]',
      dye2: '[data-a="dye"]',
    },
  },
  "tab-coffee-shots": {
    go: (d) => d.tap("tab:coffee", "cofview:1"),
    marks: {
      "what changed": ".sh:nth-child(3) .ch",
      results: ".sh:nth-child(2) .out",
      "good rating": ".sh:nth-child(2) .st",
      "weak rating": ".sh:nth-child(6) .st",
    },
  },
  "tab-coffee-undo": {
    go: (d) => d.tap("tab:coffee", "endbag:0"),
    marks: { undo: ".cofundo", "no bag": ".cofscroll .cofrow:nth-child(1)" },
  },
  "tab-coffee-next": {
    go: async (d) => {
      await toMilk(d);
      await d.tap("tab:coffee", "cof:2", "usecof");
    },
    marks: { next: ".rowsc em >> nth=1" },
  },
  "sheet-bag-new": {
    go: (d) => d.tap("tab:coffee", "newbag"),
    marks: {
      "roast date": ".sheet .pairf label:nth-child(2)",
      shortcuts: ".sheet .line",
      "old bag": ".sheet .line:last-of-type",
    },
  },
  "sheet-bag-correct": { go: (d) => d.tap("tab:coffee", "fixbag:0") },
  "sheet-coffee-add": {
    go: (d) => d.tap("tab:coffee", "addcof"),
    marks: { "start from": ".sheet .menu" },
  },
  "sheet-coffee-edit": { go: (d) => d.tap("tab:coffee", "editcof"), marks: { remove: ".sheet .line" } },

  // --- Parts, close up

  "part-drinks": { go: async () => {}, crop: ".menu" },
  "part-path": { go: toMilk, crop: ".steps" },
  "part-ring": {
    go: async (d) => {
      await d.tap("dosing");
      await d.run(1200);
    },
    crop: `${TRIO} .ringed`,
  },
  "part-dial": { go: toBrew, crop: ".stack .sd:nth-child(2)" },
  "part-dial-extra": {
    go: async (d) => {
      await toMilk(d);
      await weighMilk(d, "1.15");
    },
    crop: `${ROW(2)} .dial`,
  },
  "part-was": { go: (d) => d.tap("tab:brew", "less:grind"), crop: ".four" },
  "part-choices": { go: async () => {}, crop: ".opicks" },
  "part-grinder": { go: async () => {}, crop: ".gpill" },
  "part-next": { go: async () => {}, crop: '[data-a="next"]' },
  "part-tap": { go: toBrew, crop: "div.act span" },
  "part-stop": {
    go: async (d) => {
      await toBrew(d);
      await d.tap("tap:brew");
      await d.run(3000);
    },
    crop: '[data-a="stop"]',
  },
  "part-switches": { go: (d) => d.tap("drink:0", "tab:steam"), crop: ".rows" },
  "part-segments": { go: (d) => d.tap("tab:coffee"), crop: ".menu.mini" },
  "part-strip": {
    go: async (d) => {
      await finishFlatWhite(d);
      await d.tap("idle");
    },
    crop: ".strip",
  },
  "part-notice": { go: (d) => d.tap("more:dose", "less:grind"), crop: ".words" },
  "part-numbers": { go: finishFlatWhite, crop: ".sum .panel:nth-child(1)" },
  "part-stars": {
    go: async (d) => {
      await finishFlatWhite(d);
      await d.tap("star:3");
    },
    crop: ".sum .stars",
  },
  "part-shots": { go: (d) => d.tap("tab:coffee", "cofview:1"), crop: ".shots" },
} satisfies Record<string, Screen>;

export type ScreenName = keyof typeof screens;

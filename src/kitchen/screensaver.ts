import { PATTERN_NAMES, type PatternName } from "../patterns/patterns.ts";
import { within, type Range } from "../components/range.ts";
import { isParts, type Parts } from "./kept.ts";

/** With `off`, Ritual stays on screen. */
export const SHOWN = ["pattern", "paintings", "photos", "link", "black", "off"] as const;
/** What has a place on it. Three have a clock or a wide widget that everything else goes around. */
export const LAYOUTS = ["low", "wide", "center", "corners", "picture"] as const;
export type Layout = (typeof LAYOUTS)[number];
export const PLACES = ["wide", "topLeft", "topRight", "bottomLeft", "bottomRight"] as const;
export type Place = (typeof PLACES)[number];
export const WIDGETS = ["clock", "water", "cleaning", "coffee", "insight", "weather"] as const;
export type Widget = (typeof WIDGETS)[number];

export const CLOCK_FONTS = ["geist", "outfit", "fraunces", "instrument", "oswald"] as const;
/** For everything but the time. */
export const WIDGET_FONTS = ["geist", "newsreader", "jetbrains"] as const;

/** From the top to the bottom, as in the settings. */
export const PLACES_OF: Readonly<Record<Layout, readonly Place[]>> = {
  low: ["bottomLeft", "bottomRight"],
  wide: ["topLeft", "topRight", "wide"],
  center: ["bottomLeft", "bottomRight"],
  corners: ["topLeft", "topRight", "bottomLeft", "bottomRight"],
  picture: [],
};
/** Its clock isn't in one of the places. */
export const hasOwnClock = (layout: Layout): boolean => layout === "low" || layout === "center";
/** When pictures are in black and white. The night is Decaid's bedtime and morning. */
export const GRAY = ["always", "night", "never"] as const;
/** In minutes. */
export const PHOTO_TIMES = [1, 10, 60] as const;

/** In days. */
export const NEW_EVERY = [1, 3, 7] as const;

export const PATTERN_SPEEDS: Range = { min: 25, max: 200, step: 5 };

/** Where the weather is for. Somebody looked it up by its name. */
export interface WeatherPlace {
  readonly name: string;
  readonly latitude: number;
  readonly longitude: number;
}

/** What's on the tablet while the machine sleeps. */
export interface Screensaver {
  /** Without any photos, it's black either way. */
  readonly shows: (typeof SHOWN)[number];
  readonly layout: Layout;
  /** One for all layouts, so that a corner stays as it is when somebody tries another layout. */
  readonly widgets: Readonly<Record<Place, Widget | "none">>;
  /** How dark it is behind the widgets, in percent. */
  readonly shadeTop: number;
  readonly shadeBottom: number;
  readonly clockFont: (typeof CLOCK_FONTS)[number];
  readonly widgetFont: (typeof WIDGET_FONTS)[number];
  /** `undefined` until somebody has chosen one. */
  readonly weatherPlace: WeatherPlace | undefined;
  readonly gray: (typeof GRAY)[number];
  readonly pattern: PatternName;
  /** In percent of the pattern's own pace. */
  readonly patternSpeed: number;
  readonly photoTime: (typeof PHOTO_TIMES)[number];
  /** How long paintings and pictures from a link are kept. */
  readonly newEvery: (typeof NEW_EVERY)[number];
  /** In percent. `AS_THE_TABLET_WANTS` is not dimmed, and 0 is as dark as the tablet goes, which on some is still easy to read. */
  readonly brightnessByDay: number;
  readonly brightnessAtNight: number;
}

export const FIRST_SCREENSAVER: Screensaver = {
  shows: "photos",
  layout: "center",
  widgets: { wide: "clock", topLeft: "none", topRight: "none", bottomLeft: "clock", bottomRight: "none" },
  shadeTop: 60,
  shadeBottom: 60,
  clockFont: "geist",
  widgetFont: "geist",
  weatherPlace: undefined,
  gray: "night",
  pattern: "silk",
  patternSpeed: 100,
  photoTime: 10,
  newEvery: 7,
  brightnessByDay: 40,
  brightnessAtNight: 0,
};

export function readScreensaver(kept: Parts, initial: Screensaver): Screensaver {
  const oneOf = <T>(all: readonly T[], value: unknown, otherwise: T) => all.find((each) => each === value) ?? otherwise;
  const widgets = isParts(kept.widgets) ? kept.widgets : {};
  const widgetAt = (place: Place) =>
    oneOf<Widget | "none">([...WIDGETS, "none"], widgets[place], initial.widgets[place]);
  return {
    shows: oneOf(SHOWN, kept.shows, initial.shows),
    layout: oneOf(LAYOUTS, kept.layout, layoutOf(kept.clock) ?? initial.layout),
    widgets: {
      wide: widgetAt("wide"),
      topLeft: widgetAt("topLeft"),
      topRight: widgetAt("topRight"),
      bottomLeft: widgetAt("bottomLeft"),
      bottomRight: widgetAt("bottomRight"),
    },
    shadeTop: readPercent(kept.shadeTop, initial.shadeTop),
    shadeBottom: readPercent(kept.shadeBottom, initial.shadeBottom),
    clockFont: oneOf(CLOCK_FONTS, kept.clockFont, initial.clockFont),
    widgetFont: oneOf(WIDGET_FONTS, kept.widgetFont, initial.widgetFont),
    weatherPlace: readWeatherPlace(kept.weatherPlace),
    gray: oneOf(GRAY, kept.gray, initial.gray),
    pattern: oneOf(PATTERN_NAMES, kept.pattern, initial.pattern),
    patternSpeed:
      typeof kept.patternSpeed === "number" ? within(PATTERN_SPEEDS, kept.patternSpeed) : initial.patternSpeed,
    photoTime: oneOf(PHOTO_TIMES, kept.photoTime, initial.photoTime),
    newEvery: oneOf(NEW_EVERY, kept.newEvery, initial.newEvery),
    brightnessByDay: readPercent(kept.brightnessByDay, initial.brightnessByDay),
    brightnessAtNight: readPercent(kept.brightnessAtNight, initial.brightnessAtNight),
  };
}

function readWeatherPlace(kept: unknown): WeatherPlace | undefined {
  if (!isParts(kept)) return undefined;
  const { name, latitude, longitude } = kept;
  return typeof name === "string" && typeof latitude === "number" && typeof longitude === "number"
    ? { name, latitude, longitude }
    : undefined;
}

/** Until 0.7, there was only a clock, which was large, small or off. */
function layoutOf(clock: unknown): Layout | undefined {
  return clock === "large" ? "center" : clock === "small" ? "corners" : clock === "off" ? "picture" : undefined;
}

/** What's at each place of the layout. Nothing is there twice, which it could be after a change of the layout. */
export function widgetsOn({ layout, widgets }: Screensaver): ReadonlyMap<Place, Widget> {
  const shown = new Map<Place, Widget>();
  const seen = new Set<Widget>(hasOwnClock(layout) ? ["clock"] : []);
  for (const place of PLACES) {
    const widget = widgets[place];
    if (!PLACES_OF[layout].includes(place) || widget === "none" || seen.has(widget)) continue;
    seen.add(widget);
    shown.set(place, widget);
  }
  return shown;
}

/** If it was at another place of this layout, it moves. */
export function withWidget(now: Screensaver, place: Place, widget: Widget | "none"): Screensaver {
  const widgets = { ...now.widgets };
  for (const other of PLACES_OF[now.layout]) if (widgets[other] === widget) widgets[other] = "none";
  return { ...now, widgets: { ...widgets, [place]: widget } };
}

export function readPercent(value: unknown, otherwise: number): number {
  return typeof value === "number" && value >= 0 && value <= 100 ? Math.round(value) : otherwise;
}

/** In minutes since midnight, by the tablet's clock. */
export interface Night {
  readonly bedtime: number;
  readonly morning: number;
}
/** What Decaid has when nobody changed it, for as long as it hasn't answered. */
const FIRST_NIGHT: Night = { bedtime: 22 * 60, morning: 7 * 60 };
export const nightOf = ({ bedtime, morning }: Partial<Night>): Night => ({
  bedtime: bedtime ?? FIRST_NIGHT.bedtime,
  morning: morning ?? FIRST_NIGHT.morning,
});
const DAY = 24 * 60;
/** Either can be after midnight. When both are the same, there's no night. */
export function isNight(now: Date, { bedtime, morning }: Night): boolean {
  const since = (from: number, to: number) => (to - from + DAY) % DAY;
  return since(bedtime, now.getHours() * 60 + now.getMinutes()) < since(bedtime, morning);
}
export const isGray = ({ gray }: Screensaver, now: Date, night: Night): boolean =>
  gray === "always" || (gray === "night" && isNight(now, night));

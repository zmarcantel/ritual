import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation } from "../../test/fake-station.ts";
import { createUnits, UnitsContext } from "../components/units.ts";
import { CleaningContext, createCleaning } from "../drink/cleaning.ts";
import { createDrink } from "../drink/drink.ts";
import { createShelf, ShelfContext } from "../drink/shelf.ts";
import { TankContext, type Tank } from "../drink/tank.ts";
import { createKitchen, KitchenContext } from "../kitchen/kitchen.ts";
import { FIRST_SCREENSAVER, LAYOUTS, type Screensaver } from "../kitchen/screensaver.ts";
import { StationContext } from "../station/context.ts";
import type { BagId, Coffee, CoffeeId } from "../station/coffees.ts";
import { NOT_RATED, type CountedShot, type ShotId } from "../station/saved-shot.ts";
import type { PhotoId } from "../station/photos.ts";
import type { ProfileId } from "../station/profiles.ts";
import type { WakeUpId } from "../station/rest.ts";
import type { Screen } from "./asleep.ts";
import { SleepScreen } from "./SleepScreen.tsx";
import { createWakeUps, WakeUpsContext } from "./wake-ups.ts";
import { WeatherContext, type Forecast } from "./weather.ts";

beforeEach(() => void vi.useFakeTimers({ now: new Date(2026, 11, 30, 21, 41) }));
afterEach(() => vi.useRealTimers());

const leave = vi.fn<() => void>();
const ASLEEP = { readings: { state: { type: "sleeping" } } } as const;
const EARLY = { id: "one" as WakeUpId, at: 390, days: [1, 2, 3, 4, 5], isOn: true, staysOnFor: 60 } as const;

async function show(
  screensaver: Partial<Screensaver> = {},
  change: Parameters<typeof createFakeStation>[0] = {},
  tank: Partial<Tank> = {},
  forecast?: Forecast,
) {
  const station = createFakeStation({
    machine: ASLEEP,
    rest: { wakeUps: [EARLY] },
    store: { all: { screensaver } },
    ...change,
  });
  const [now, setNow] = createSignal<Screen>("asleep");
  const sleeping = {
    get screen() {
      return now();
    },
    ask: () => void setNow("asking"),
    leave,
  };
  render(() => {
    const kitchen = createKitchen(station);
    const shelf = createShelf(station, kitchen, createDrink(station, kitchen));
    return (
      <StationContext value={station}>
        <KitchenContext value={kitchen}>
          <UnitsContext value={createUnits(() => kitchen.preferences.now.units)}>
            <WakeUpsContext value={createWakeUps(station, kitchen)}>
              <TankContext value={{ needsFilling: false, level: undefined, filled: undefined, ...tank } as Tank}>
                <CleaningContext value={createCleaning(station, kitchen)}>
                  <ShelfContext value={shelf}>
                    <WeatherContext value={{ forecast, watch: () => () => {}, find: async () => [] }}>
                      <SleepScreen sleeping={sleeping} />
                    </WeatherContext>
                  </ShelfContext>
                </CleaningContext>
              </TankContext>
            </WakeUpsContext>
          </UnitsContext>
        </KitchenContext>
      </StationContext>
    );
  });
  await settle();
  return station;
}
async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
  flush();
}
const page = () => screen.getByRole("main");
const tap = async (on: Element = page()) => {
  fireEvent.pointerDown(on, { pointerId: 1, isPrimary: true });
  fireEvent.pointerUp(on, { pointerId: 1, isPrimary: true });
  flush();
  if (on !== page()) fireEvent.click(on);
  await settle();
};
const button = (name: string) => screen.queryByRole("button", { name });

test("it says what time it is, and when the machine wakes", async () => {
  await show();
  expect(page()).toHaveTextContent(/^9:41Wakes at 6:30 AM tomorrow$/);
  expect(button("Wake the machine")).toBeNull();
});

test("without a wake-up time or a machine, it doesn't promise one", async () => {
  const station = await show({}, { rest: { wakeUps: [] } });
  expect(page()).toHaveTextContent(/^9:41$/);
  station.change({ machine: undefined, rest: { wakeUps: [EARLY] } });
  expect(page()).toHaveTextContent("The machine isn't connected");
  await tap();
  expect(button("Wake the machine")).toBeNull();
  expect(button("Just open Ritual")).toBeVisible();
});

test("one tap heats nothing, and gives the choice", async () => {
  const station = await show();
  await tap();
  expect(station.commands.wake).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1_000);
  await tap(button("Just open Ritual")!);
  expect(leave).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(1_000);
  await tap(button("Wake the machine")!);
  expect(station.commands.wake).toHaveBeenCalledOnce();
});

test("a double tap wakes it, also if the second one is on a button that only just came", async () => {
  const station = await show();
  leave.mockClear();
  await tap();
  await tap(button("Just open Ritual")!);
  expect(station.commands.wake).toHaveBeenCalledOnce();
  expect(leave).not.toHaveBeenCalled();
});

test("what goes wrong with waking it is on screen", async () => {
  const station = await show();
  station.commands.wake.mockResolvedValue({ type: "unconfirmed" });
  await tap();
  await tap();
  expect(screen.getByRole("alert")).toHaveTextContent("It doesn't seem to have worked.");
});

test("without a clock there's nothing until somebody taps", async () => {
  await show({ layout: "picture" });
  expect(page()).toHaveTextContent(/^$/);
  await tap();
  expect(page()).toHaveTextContent("9:41Wakes at 6:30 AM tomorrow");
});

test("photos take turns, and black has none", async () => {
  const all = ["a", "b"] as PhotoId[];
  await show({ photoTime: 1 }, { photos: { all } });
  const sources = () => [...page().querySelectorAll("img")].map((image) => image.getAttribute("src"));
  const [first] = sources();
  await vi.advanceTimersByTimeAsync(60_000);
  await settle();
  // The new one covers the one before.
  expect(sources()).toHaveLength(2);
  expect(sources()[0]).toBe(first);
  expect(sources()[1]).not.toBe(first);
});
test("black is black, whatever photos there are", async () => {
  await show({ shows: "black" }, { photos: { all: ["a"] as PhotoId[] } });
  expect(page().querySelector("img")).toBeNull();
});

test("photos turn black and white when the night begins, or as somebody likes", async () => {
  vi.setSystemTime(new Date(2026, 11, 30, 21, 58));
  const photos = { photos: { all: ["a"] as PhotoId[] } };
  await show({}, photos);
  expect(page()).not.toHaveAttribute("data-gray");
  await vi.advanceTimersByTimeAsync(3 * 60_000);
  flush();
  expect(page()).toHaveAttribute("data-gray");
  cleanup();
  await show({ gray: "never" }, photos);
  expect(page()).not.toHaveAttribute("data-gray");
  cleanup();
  vi.setSystemTime(new Date(2026, 11, 30, 12));
  await show({ gray: "always" }, photos);
  expect(page()).toHaveAttribute("data-gray");
});

test("a tap says what the painting is", async () => {
  const photo = "a" as PhotoId;
  const paintings = { since: 1, shown: [{ painting: 10481, photo }] };
  await show(
    {},
    // One that isn't in the list is on its way out.
    { store: { all: { screensaver: { shows: "paintings" }, paintings } }, paintings: { all: ["b" as PhotoId, photo] } },
  );
  expect(page().querySelector("img")).toHaveAttribute("src", expect.stringMatching(/,a$/));
  expect(screen.queryByText("Heart of the Andes")).toBeNull();
  await tap();
  expect(screen.getByText("Heart of the Andes")).toBeVisible();
});

test("with little water, that takes the place of when it wakes, also without a clock", async () => {
  await show({}, {}, { needsFilling: true });
  expect(page()).toHaveTextContent(/^9:41Water will be low at next wake$/);
  cleanup();
  await show({ layout: "picture" }, {}, { needsFilling: true });
  expect(page()).toHaveTextContent(/^Water will be low at next wake$/);
  cleanup();
  await show({}, { rest: { wakeUps: [] } }, { needsFilling: true });
  expect(page()).toHaveTextContent(/^9:41$/);
});

test("the water is in percent as soon as Ritual knows what's usual", async () => {
  const widgets = {
    wide: "none",
    topLeft: "none",
    topRight: "water",
    bottomLeft: "none",
    bottomRight: "none",
  } as const;
  await show({ layout: "corners", widgets }, {}, { level: 31.2 });
  expect(page()).toHaveTextContent(/^31mmof water$/);
  cleanup();
  await show({ layout: "corners", widgets }, {}, { level: 31.2, filled: 65 });
  expect(page()).toHaveTextContent(/^65%31mm of water$/);
  cleanup();
  // Nobody knows it without a machine.
  await show({ layout: "corners", widgets }, {}, { level: undefined });
  expect(page()).toHaveTextContent(/^$/);
});

test("a warning is there in every layout, once, and in the place of when it wakes", async () => {
  for (const layout of LAYOUTS) {
    for (const wide of ["clock", "water"] as const) {
      const widgets = { ...FIRST_SCREENSAVER.widgets, wide };
      await show({ layout, widgets }, {}, { needsFilling: true });
      expect(screen.getAllByText("Water will be low at next wake")).toHaveLength(1);
      expect(screen.queryByText(/^Wakes at/)).toBeNull();
      await tap();
      expect(screen.getAllByText("Water will be low at next wake")).toHaveLength(1);
      cleanup();
    }
  }
});

test("the buttons go where no widget is, so a tap hides none", async () => {
  const at = async (now: Partial<Screensaver>) => {
    await show(now, {}, { level: 31 });
    await tap();
    const place = button("Just open Ritual")!.closest("[data-at]")!.getAttribute("data-at");
    expect(page().querySelector("[data-covered]")).toBeNull();
    cleanup();
    return place;
  };
  const taken = { ...FIRST_SCREENSAVER.widgets, bottomRight: "water" } as const;
  expect(await at({ layout: "corners" })).toBe("corner");
  expect(await at({ layout: "corners", widgets: taken })).toBe("middle");
  expect(await at({ layout: "center", widgets: taken })).toBe("middle");
  expect(await at({ layout: "low", widgets: taken })).toBe("line");
  // There, that corner has no widget.
  expect(await at({ layout: "wide", widgets: taken })).toBe("corner");
});

const NOWHERE = { wide: "none", topLeft: "none", topRight: "none", bottomLeft: "none", bottomRight: "none" } as const;
const daysAgo = (days: number) => new Date(2026, 11, 30 - days, 9).getTime();
const FLUSH = {
  id: "flush" as ProfileId,
  title: "Cleaning/Forward flush",
  folder: "Cleaning",
  name: "Forward flush",
  author: undefined,
  notes: undefined,
  temperature: 85,
  targetYield: undefined,
  steps: [],
} as const;
const kiamabara = (left: number | undefined, name = "Kiamabara"): Coffee => ({
  id: name as CoffeeId,
  roaster: "Northside",
  name,
  country: undefined,
  region: undefined,
  processing: undefined,
  variety: [],
  notes: undefined,
  bags: [{ id: name as BagId, size: 250, left, roastedAt: daysAgo(9), roastLevel: undefined }],
  finished: undefined,
  look: undefined,
});

test("a cleaning that's due is in its widget, or else a warning in every layout", async () => {
  const station = { profiles: { forCleaning: [FLUSH] }, machine: ASLEEP, rest: { wakeUps: [EARLY] } };
  const showCleaned = async (days: number, now: Partial<Screensaver>, isLow = false) => {
    const { title } = FLUSH;
    const cleanings = {
      done: { [title]: daysAgo(0) },
      withDetergent: { [title]: daysAgo(days) },
      reminders: { [title]: { every: 7, countsWaterOnly: false } },
    };
    await show({}, { ...station, store: { all: { cleanings, screensaver: now } } }, { needsFilling: isLow });
  };
  const widgets = { ...NOWHERE, topLeft: "cleaning" } as const;
  await showCleaned(4, { layout: "corners", widgets });
  expect(page()).toHaveTextContent(/^4 daysof 7 since Forward Flush$/);
  cleanup();
  await showCleaned(9, { layout: "corners", widgets });
  expect(page()).toHaveTextContent(/^9 daysForward Flush overdue$/);
  cleanup();
  for (const layout of LAYOUTS) {
    await showCleaned(7, { layout, widgets: NOWHERE }, true);
    expect(screen.getAllByText("Forward Flush is due")).toHaveLength(1);
    expect(screen.getAllByText("Water will be low at next wake")).toHaveLength(1);
    cleanup();
    await showCleaned(6, { layout, widgets: NOWHERE });
    expect(screen.queryByText("Forward Flush is due")).toBeNull();
    cleanup();
  }
});

test("the last cleaning is there without a reminder too", async () => {
  const all = {
    cleanings: { done: { [FLUSH.title]: daysAgo(1) } },
    screensaver: { layout: "corners", widgets: { ...NOWHERE, topLeft: "cleaning" } },
  };
  const station = await show({}, { profiles: { forCleaning: undefined }, store: { all } });
  expect(station.commands.askProfiles).toHaveBeenCalled();
  station.change({ profiles: { forCleaning: [FLUSH] } });
  await settle();
  expect(page()).toHaveTextContent(/^1 daysince Forward Flush$/);
});

test("the bag in use is in a corner, and up to three are below the line", async () => {
  const shelf = { chosen: "Kiamabara" };
  const coffees = { all: [kiamabara(200, "Huila"), kiamabara(140), kiamabara(90, "Kieni"), kiamabara(80, "Sidra")] };
  const bags = (screensaver: object) => show({}, { coffees, store: { all: { shelf, screensaver } } });
  await bags({ layout: "corners", widgets: { ...NOWHERE, topRight: "coffee" } });
  expect(page()).toHaveTextContent(/^140gKiamabararoasted 9 days ago$/);
  cleanup();
  await bags({ layout: "wide", widgets: { ...NOWHERE, wide: "coffee" } });
  expect(page()).toHaveTextContent(/^140gKiamabara200gHuila90gKieni$/);
});

test("the weather is for a city that somebody chose, and there's none that's old", async () => {
  const widgets = { ...NOWHERE, topRight: "weather" } as const;
  await show({ layout: "corners", widgets });
  expect(page()).toHaveTextContent("No city for the weather yet");
  cleanup();
  const weatherPlace = { name: "Berlin", latitude: 52, longitude: 13 };
  await show({ layout: "corners", widgets, weatherPlace });
  expect(page()).toHaveTextContent(/^$/);
  cleanup();
  const day = (date: number) =>
    ({ temperature: 9 + date, sky: "clear", date: new Date(2027, 0, date).getTime() }) as const;
  const days = [{ ...day(0), date: daysAgo(-1) }, day(1), day(2)];
  const forecast: Forecast = { at: 0, now: { temperature: 6.6, sky: "rain", isNight: true }, days };
  await show({ layout: "corners", widgets, weatherPlace }, {}, {}, forecast);
  expect(page()).toHaveTextContent(/^7°Now9°Tomorrow$/);
  cleanup();
  // 20.4°C is 68.7°F.
  const inFahrenheit = {
    screensaver: { layout: "corners", widgets, weatherPlace },
    preferences: { units: { temperature: "°F" } },
  };
  await show({}, { store: { all: inFahrenheit } }, {}, { ...forecast, now: { ...forecast.now, temperature: 20.4 } });
  expect(page()).toHaveTextContent(/^69°Now/);
  cleanup();
  await show({ layout: "wide", widgets: { ...NOWHERE, wide: "weather" }, weatherPlace }, {}, {}, forecast);
  expect(page()).toHaveTextContent(/^7°Now9°Tomorrow10°Friday11°Saturday$/);
});

test("an insight stays all day, and is noted so that tomorrow has another", async () => {
  const shot = (id: number): CountedShot => ({
    id: String(id) as ShotId,
    madeAt: daysAgo(id),
    recipe: { dose: 18, targetYield: 36, grind: undefined, temperature: undefined },
    weight: 36,
    seconds: undefined,
    rating: NOT_RATED,
    grinder: undefined,
    coffee: undefined,
    drink: undefined,
    profileTitle: undefined,
  });
  const all = Array.from({ length: 16 }, (_, id) => shot(id)).reverse();
  const widgets = { ...NOWHERE, topLeft: "insight" } as const;
  const station = await show({ layout: "corners", widgets }, { history: { all } });
  expect(station.commands.askAllShots).toHaveBeenCalled();
  expect(page()).toHaveTextContent(/^288gof coffee groundsince December 15$/);
  const day = 24 * 60 * 60_000;
  await vi.advanceTimersByTimeAsync(day);
  flush();
  expect(page()).not.toHaveTextContent("of coffee ground");
  expect(page().textContent).not.toBe("");
});

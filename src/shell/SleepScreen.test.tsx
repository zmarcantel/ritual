import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation } from "../../test/fake-station.ts";
import { createUnits, UnitsContext } from "../components/units.ts";
import { TankContext, type Tank } from "../drink/tank.ts";
import { createKitchen, KitchenContext } from "../kitchen/kitchen.ts";
import { FIRST_SCREENSAVER, LAYOUTS, type Screensaver } from "../kitchen/screensaver.ts";
import { StationContext } from "../station/context.ts";
import type { PhotoId } from "../station/photos.ts";
import type { WakeUpId } from "../station/rest.ts";
import type { Screen } from "./asleep.ts";
import { SleepScreen } from "./SleepScreen.tsx";
import { createWakeUps, WakeUpsContext } from "./wake-ups.ts";

beforeEach(() => void vi.useFakeTimers({ now: new Date(2026, 11, 30, 21, 41) }));
afterEach(() => vi.useRealTimers());

const leave = vi.fn<() => void>();
const ASLEEP = { readings: { state: { type: "sleeping" } } } as const;
const EARLY = { id: "one" as WakeUpId, at: 390, days: [1, 2, 3, 4, 5], isOn: true, staysOnFor: 60 } as const;

async function show(
  screensaver: Partial<Screensaver> = {},
  change: Parameters<typeof createFakeStation>[0] = {},
  tank: Partial<Tank> = {},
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
    return (
      <StationContext value={station}>
        <KitchenContext value={kitchen}>
          <UnitsContext value={createUnits(() => kitchen.preferences.now.units)}>
            <WakeUpsContext value={createWakeUps(station, kitchen)}>
              <TankContext value={{ needsFilling: false, level: undefined, filled: undefined, ...tank } as Tank}>
                <SleepScreen sleeping={sleeping} />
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

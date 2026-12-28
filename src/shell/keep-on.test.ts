import { createRoot, createSignal, flush } from "solid-js";
import { afterEach, expect, test } from "vitest";
import { createFakeStation } from "../../test/fake-station.ts";
import type { Screen } from "./asleep.ts";
import { keepScreenOn } from "./keep-on.ts";

let dispose: () => void;
afterEach(() => dispose());

const ASLEEP = { readings: { state: { type: "sleeping" } } } as const;
const READY = { readings: { state: { type: "ready" } } } as const;

function setUp(next: Date | undefined) {
  const station = createFakeStation({ machine: READY });
  const [screen, setScreen] = createSignal<Screen>("awake");
  createRoot((end) => {
    dispose = end;
    const sleeping = {
      get screen() {
        return screen();
      },
      ask: () => {},
      leave: () => {},
    };
    keepScreenOn(station, sleeping, { next });
  });
  flush();
  const isKeptOn = () => station.commands.keepOn.mock.lastCall?.[0];
  return { station, setScreen, isKeptOn };
}

test("the screen stays on for as long as the machine sleeps, also while somebody uses Ritual", () => {
  const { station, setScreen, isKeptOn } = setUp(new Date(2026, 11, 31, 6, 30));
  expect(isKeptOn()).toBe(false);
  station.change({ machine: ASLEEP });
  expect(isKeptOn()).toBe(true);
  // The machine is gone for a moment, in the middle of the night.
  setScreen("asleep");
  station.change({ machine: undefined });
  flush();
  expect(isKeptOn()).toBe(true);
  setScreen("awake");
  station.change({ machine: READY });
  flush();
  expect(isKeptOn()).toBe(false);
});

test("without a wake-up time the tablet may turn its screen off", () => {
  const { station, isKeptOn } = setUp(undefined);
  station.change({ machine: ASLEEP });
  expect(isKeptOn()).toBe(false);
});

test("Decaid is asked again after it was gone, because it forgets", () => {
  const { station } = setUp(new Date(2026, 11, 31, 6, 30));
  station.change({ machine: ASLEEP });
  station.change({ connection: { type: "lost" } });
  station.change({ connection: { type: "ready" } });
  expect(station.commands.keepOn.mock.calls.map(([is]) => is)).toEqual([false, true, false, true]);
});

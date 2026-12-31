import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import type { LoadedProfile } from "../station/machine.ts";
import type { PlannedStep, ProfileId, SavedProfile } from "../station/profiles.ts";
import type { Run } from "../station/runs.ts";
import { createCleaning, type Cleaning } from "./cleaning.ts";

const rise: PlannedStep = { controls: "pressure", target: 9, isGradual: false, seconds: 10, canEndEarly: false };
const cleaningProfile = (title: string, name: string): SavedProfile => ({
  id: title as ProfileId,
  title,
  folder: "Cleaning",
  name,
  author: undefined,
  notes: undefined,
  temperature: 85,
  targetYield: undefined,
  steps: [rise, rise, rise],
});
const SPRING = cleaningProfile("Cleaning/Weber Spring Clean", "Weber Spring Clean");
const FORWARD = cleaningProfile("Cleaning/Forward flush", "Forward flush");
const COFFEE = { title: "A profile", isForDrinking: true, steps: [] };
const CLEANS = { title: FORWARD.title, isForDrinking: false, steps: [] };
const RECIPE = { profile: { title: "A profile", steps: [{}] }, targetYield: 40 } as unknown as LoadedProfile;

const TODAY = new Date("2027-01-10T09:00:00");
let station: FakeStation;
let kitchen: Kitchen;
let cleaning: Cleaning;
let dispose: () => void;
function begin(store: Record<string, object> = {}, profile = COFFEE) {
  station = createFakeStation({
    profiles: { forCleaning: [SPRING, FORWARD] },
    machine: { loaded: RECIPE, profile },
    store: { all: store },
  });
  createRoot((end) => {
    dispose = end;
    kitchen = createKitchen(station);
    cleaning = createCleaning(station, kitchen);
  });
  flush();
}
beforeEach(() => {
  vi.useFakeTimers({ now: TODAY });
  begin();
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
});
/** Solid's changes and the answers of commands, one after another. */
async function act(what: () => void) {
  what();
  for (let time = 0; time < 4; time++) {
    flush();
    await vi.advanceTimersByTimeAsync(0);
  }
}
let number = 0;
beforeEach(() => {
  number = 0;
});
async function run(furthestStep: number, secondsAtStep: number) {
  number++;
  const latest: Run = {
    number,
    what: "cleaning",
    phase: "running",
    seconds: 5,
    volume: 0,
    weight: undefined,
    furthestStep: 0,
    secondsAtStep: 5,
  };
  await act(() => station.change({ runs: { latest } }));
  const over: Run = { ...latest, phase: "over", seconds: 24, furthestStep, secondsAtStep };
  await act(() => station.change({ runs: { latest: over } }));
}
const load = (profile: typeof COFFEE) => act(() => station.change({ machine: { profile } }));

test("from detergent to clean, and then the recipe comes back", async () => {
  expect(cleaning.jobs?.map(({ name }) => name)).toEqual(["Forward Flush", "Spring Clean"]);
  await act(() => cleaning.choose(FORWARD.title));
  expect(cleaning.job).toMatchObject({ name: "Forward Flush", seconds: 30, isMeasured: false, lastDone: undefined });
  await act(() => cleaning.open("run"));
  expect(station.commands.useProfile).not.toHaveBeenCalled();
  let hide = () => {};
  await act(() => (hide = cleaning.show()));
  expect(station.commands.useProfile).toHaveBeenCalledExactlyOnceWith(FORWARD.id);
  await load(CLEANS);
  expect(cleaning.isLoaded).toBe(true);
  await act(() => hide());
  // It was only looked at, so the next espresso is coffee again.
  expect(station.commands.load).toHaveBeenCalledExactlyOnceWith(RECIPE);
  await load(COFFEE);
  await act(() => (hide = cleaning.show()));
  await load(CLEANS);

  await run(2, 10);
  await act(() => hide());
  expect(cleaning).toMatchObject({ step: "rinse", hasDetergent: true, wasStopped: false });
  expect(cleaning.job).toMatchObject({ seconds: 24, isMeasured: true, lastDone: undefined });
  await act(() => cleaning.open("waterOnly"));
  // Whoever taps now rinses, whatever is on screen.
  expect(station.commands.load).toHaveBeenCalledOnce();
  await run(2, 10);
  expect(cleaning).toMatchObject({ step: "done", hasDetergent: false });
  expect(cleaning.job?.lastDone).toBe(TODAY.getTime());
  expect(station.commands.load).toHaveBeenCalledTimes(2);
  await load(COFFEE);
  await act(() => cleaning.choose(undefined));
  expect(cleaning.job).toBeUndefined();
  expect(kitchen.cleanings.now.recipe).toBeUndefined();
});

/** Chosen, and about to run. */
async function ready(usesDetergent: boolean) {
  await act(() => cleaning.choose(FORWARD.title));
  await act(() => cleaning.useDetergent(usesDetergent));
  await act(() => cleaning.open("run"));
  await act(() => void cleaning.show());
  await load(CLEANS);
}

test("without detergent it's one run, and coffee is never in the way", async () => {
  await ready(false);
  await run(1, 3);
  expect(cleaning).toMatchObject({ step: "run", hasDetergent: false, wasStopped: true });
  await run(2, 10);
  expect(cleaning).toMatchObject({ step: "done", hasDetergent: false, wasStopped: false });
  expect(cleaning.job?.lastDone).toBe(TODAY.getTime());
  // The next one has detergent again.
  await act(() => cleaning.choose(FORWARD.title));
  expect(cleaning.usesDetergent).toBe(true);
});

test("whoever knows that there's no detergent can skip the rinse, and gets the recipe back", async () => {
  await ready(true);
  await run(2, 10);
  await act(() => cleaning.useDetergent(false));
  expect(cleaning).toMatchObject({ usesDetergent: true, hasDetergent: true });
  await act(() => cleaning.skipRinse());
  expect(cleaning).toMatchObject({ step: "done", hasDetergent: false });
  expect(cleaning.job?.lastDone).toBe(TODAY.getTime());
  expect(station.commands.load).toHaveBeenCalledWith(RECIPE);
  await load(COFFEE);

  await ready(true);
  await run(1, 3);
  await act(() => cleaning.skipRinse());
  expect(cleaning).toMatchObject({ job: undefined, hasDetergent: false });
});

test("a run that was stopped doesn't count, also in its last step", async () => {
  await act(() => cleaning.choose(FORWARD.title));
  await act(() => cleaning.open("run"));
  await act(() => void cleaning.show());
  await load(CLEANS);
  await run(1, 3);
  expect(cleaning).toMatchObject({ step: "rinse", hasDetergent: true, wasStopped: true });
  await act(() => cleaning.open("waterOnly"));
  await run(2, 4);
  expect(cleaning).toMatchObject({ step: "waterOnly", hasDetergent: true, wasStopped: true });
  expect(cleaning.job?.isMeasured).toBe(false);
  // It can't be left like this.
  await act(() => cleaning.choose(undefined));
  expect(cleaning.job).toBeDefined();
  await run(2, 9.5);
  expect(cleaning).toMatchObject({ step: "done", hasDetergent: false, wasStopped: false });
});

test("detergent inside is remembered when Ritual opens again", async () => {
  dispose();
  const underway = { title: FORWARD.title, step: "run", hasDetergent: true, wasStopped: false };
  begin({ cleanings: { underway, recipe: RECIPE } });
  await load(COFFEE);
  expect(cleaning).toMatchObject({ step: "rinse", hasDetergent: true, wasStopped: true });
  expect(station.commands.useProfile).toHaveBeenCalledWith(FORWARD.id);
});

test("one that only had its first step isn't, but the recipe still comes back", async () => {
  dispose();
  const underway = { title: FORWARD.title, step: "run", hasDetergent: false, wasStopped: false };
  begin({ cleanings: { underway, recipe: RECIPE } }, CLEANS);
  await act(() => {});
  expect(cleaning.job).toBeUndefined();
  expect(station.commands.load).toHaveBeenCalledWith(RECIPE);
  await load(COFFEE);
  await vi.advanceTimersByTimeAsync(0);
  expect(kitchen.cleanings.now.recipe).toBeUndefined();
});

test("a recipe that somebody else chose meanwhile stays", async () => {
  dispose();
  begin({ cleanings: { recipe: RECIPE } });
  await load(COFFEE);
  expect(station.commands.load).not.toHaveBeenCalled();
  expect(kitchen.cleanings.now.recipe).toBeUndefined();
});

test("it tries again when the machine doesn't take the profile", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  station.commands.useProfile.mockResolvedValueOnce({ type: "unreachable" });
  await act(() => cleaning.choose(FORWARD.title));
  await act(() => cleaning.open("run"));
  await act(() => void cleaning.show());
  expect(station.commands.useProfile).toHaveBeenCalledOnce();
  await act(() => vi.advanceTimersByTime(3_000));
  expect(station.commands.useProfile).toHaveBeenCalledTimes(2);
  // Not all the time either when Decaid says that it's done, but it isn't.
  await vi.advanceTimersByTimeAsync(3_100);
  expect(station.commands.useProfile).toHaveBeenCalledTimes(3);
});

test("coffee's profile keeps its name during a cleaning, if anybody knows it", async () => {
  // It stays loaded for as long as this isn't answered.
  station.commands.load.mockReturnValue(new Promise(() => {}));
  await load(CLEANS);
  expect(cleaning.coffeeProfile).toBe(CLEANS.title);
  await act(() => kitchen.cleanings.change((now) => ({ ...now, recipe: RECIPE })));
  expect(cleaning.coffeeProfile).toBe("A profile");
});

test("only one with detergent starts the count again, unless somebody wants every one", async () => {
  const before = TODAY.getTime() - 5 * 86_400_000;
  begin({ cleanings: { done: { [FORWARD.title]: before } } });
  const counted = () => cleaning.jobs?.find(({ title }) => title === FORWARD.title)?.countedFrom;
  // From before Ritual noted whether there was any.
  expect(counted()).toBe(before);
  await ready(false);
  await run(2, 10);
  expect(cleaning.job?.lastDone).toBe(TODAY.getTime());
  expect(counted()).toBe(before);
  await act(() => cleaning.remind(FORWARD.title, { every: 7, countsWaterOnly: true }));
  expect(counted()).toBe(TODAY.getTime());
  await act(() => cleaning.remind(FORWARD.title, { every: 7, countsWaterOnly: false }));
  expect(counted()).toBe(before);
  await act(() => cleaning.markDone(FORWARD.title));
  expect(counted()).toBe(TODAY.getTime());
  await act(() => cleaning.remind(FORWARD.title, undefined));
  expect(kitchen.cleanings.now.reminders).toEqual({});
});

test("with a reminder, it asks for the cleanings by itself", async () => {
  station.change({ profiles: { forCleaning: undefined } });
  await act(() => {});
  expect(station.commands.askProfiles).not.toHaveBeenCalled();
  await act(() => cleaning.remind(FORWARD.title, { every: 7, countsWaterOnly: false }));
  expect(station.commands.askProfiles).toHaveBeenCalled();
});

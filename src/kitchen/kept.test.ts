import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import { createKept, KEEP_AFTER_MS, readFlat, readList, type Kept } from "./kept.ts";

const INITIAL = { seconds: 25, flow: 0.8 };
let station: FakeStation;
let steam: Kept<typeof INITIAL>;
let dispose: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  station = createFakeStation({ store: { all: undefined } });
  steam = createRoot((end) => {
    dispose = end;
    return createKept(station, "steam", INITIAL, readFlat);
  });
  flush();
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
});
const change = (part: Partial<typeof INITIAL>) => {
  steam.change((now) => ({ ...now, ...part }));
  flush();
};
const loads = (all: Readonly<Record<string, object | string>> | undefined) => {
  station.change({ store: { all } });
  flush();
};
const wait = async () => {
  await vi.advanceTimersByTimeAsync(KEEP_AFTER_MS);
  flush();
};

test("it has something sensible until Decaid answers, and then what was kept", () => {
  expect(steam.now).toEqual(INITIAL);
  loads({ steam: { seconds: 31, flow: 1 } });
  expect(steam.now).toEqual({ seconds: 31, flow: 1 });
});

test("what an older Ritual kept is made whole, and nonsense is left out", () => {
  loads({ steam: { seconds: 31, flow: "fast", old: true } });
  expect(steam.now).toEqual({ seconds: 31, flow: 0.8 });
  loads({ steam: "nothing like it" });
  expect(steam.now).toEqual(INITIAL);
});

test("changes show at once, and only the last is kept", async () => {
  loads({});
  for (const seconds of [26, 27, 28]) change({ seconds });
  expect(steam.now.seconds).toBe(28);
  expect(station.commands.keep).not.toHaveBeenCalled();
  await wait();
  expect(station.commands.keep.mock.calls).toEqual([["steam", { seconds: 28, flow: 0.8 }]]);
});

test("a change that's made before Decaid answers doesn't lose what it had", async () => {
  change({ seconds: 26 });
  await wait();
  expect(station.commands.keep).not.toHaveBeenCalled();
  loads({ steam: { seconds: 40, flow: 2 } });
  expect(steam.now).toEqual({ seconds: 26, flow: 2 });
  await wait();
  expect(station.commands.keep).toHaveBeenLastCalledWith("steam", { seconds: 26, flow: 2 });
});

test("what couldn't be kept stays, and is kept when Decaid is back", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  loads({});
  station.commands.keep.mockResolvedValueOnce({ type: "unreachable" });
  change({ seconds: 30 });
  await wait();
  loads(undefined);
  loads({ steam: INITIAL });
  expect(steam.now.seconds).toBe(30);
  await wait();
  expect(station.commands.keep).toHaveBeenLastCalledWith("steam", { seconds: 30, flow: 0.8 });
});

test("of a list, what can't be read is left out", () => {
  const read = ({ name }: { readonly name?: unknown }) => (typeof name === "string" ? name : undefined);
  expect(readList([{ name: "Oat" }, 3, { name: 4 }], read)).toEqual(["Oat"]);
  expect(readList([{}], read)).toBeUndefined();
  expect(readList("Oat", read)).toBeUndefined();
});

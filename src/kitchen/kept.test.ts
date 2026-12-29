import { SEND_EVERY_MS } from "../station/limited.ts";
import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import { createKept, TRY_AGAIN_MS, readFlat, readList, type Kept } from "./kept.ts";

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
  await vi.advanceTimersByTimeAsync(0);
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

test("what one tap changes shows at once, and is kept together", async () => {
  loads({});
  for (const seconds of [26, 27, 28]) change({ seconds });
  expect(steam.now.seconds).toBe(28);
  expect(station.commands.keep).not.toHaveBeenCalled();
  await wait();
  expect(station.commands.keep.mock.calls).toEqual([["steam", { seconds: 28, flow: 0.8 }]]);
});

test("the first change is sent at once, and then only the latest, every so often", async () => {
  loads({});
  const sent = () => station.commands.keep.mock.calls.map(([, value]) => (value as typeof INITIAL).seconds);
  // As long as a dial is turned, and not only once it's let go.
  for (let seconds = 1; seconds <= 9; seconds++) {
    change({ seconds });
    await vi.advanceTimersByTimeAsync(SEND_EVERY_MS / 4);
  }
  expect(sent()).toEqual([1, 4, 8]);
  await vi.advanceTimersByTimeAsync(SEND_EVERY_MS);
  expect(sent()).toEqual([1, 4, 8, 9]);
  await vi.advanceTimersByTimeAsync(SEND_EVERY_MS);
  change({ seconds: 10 });
  await wait();
  expect(sent()).toEqual([1, 4, 8, 9, 10]);
});

test("while Decaid is slow to answer, nothing else is sent, and then the latest", async () => {
  loads({});
  let answer!: (result: { type: "done" }) => void;
  station.commands.keep.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  change({ seconds: 26 });
  await vi.advanceTimersByTimeAsync(SEND_EVERY_MS * 2);
  for (const seconds of [27, 28]) change({ seconds });
  await vi.advanceTimersByTimeAsync(SEND_EVERY_MS * 2);
  expect(station.commands.keep).toHaveBeenCalledExactlyOnceWith("steam", { seconds: 26, flow: 0.8 });
  answer({ type: "done" });
  await wait();
  expect(station.commands.keep.mock.calls.slice(1)).toEqual([["steam", { seconds: 28, flow: 0.8 }]]);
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

test("without an answer it stays, and is sent again until there is one", async () => {
  loads({});
  station.commands.keep.mockResolvedValueOnce({ type: "unreachable" });
  change({ seconds: 30 });
  await wait();
  expect([steam.now.seconds, steam.saving]).toEqual([30, "waiting"]);
  await vi.advanceTimersByTimeAsync(TRY_AGAIN_MS);
  flush();
  expect([steam.now.seconds, steam.saving]).toEqual([30, "saved"]);
  expect(station.commands.keep.mock.calls.map(([, value]) => value)).toEqual([
    { seconds: 30, flow: 0.8 },
    { seconds: 30, flow: 0.8 },
  ]);
});

test("what couldn't be kept is kept when Decaid is back, and isn't replaced by what it had", async () => {
  loads({});
  station.commands.keep.mockResolvedValueOnce({ type: "unreachable" });
  change({ seconds: 30 });
  await wait();
  loads(undefined);
  loads({ steam: INITIAL });
  expect(steam.now.seconds).toBe(30);
  await vi.advanceTimersByTimeAsync(SEND_EVERY_MS);
  flush();
  expect(station.commands.keep).toHaveBeenLastCalledWith("steam", { seconds: 30, flow: 0.8 });
  expect(steam.saving).toBe("saved");
});

test("what Decaid refuses goes back to the last one that it took", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  loads({ steam: { seconds: 31, flow: 1 } });
  change({ seconds: 32 });
  await vi.advanceTimersByTimeAsync(SEND_EVERY_MS);
  station.commands.keep.mockResolvedValueOnce({ type: "refused", reason: "no" });
  change({ seconds: 40 });
  await vi.advanceTimersByTimeAsync(SEND_EVERY_MS);
  flush();
  expect([steam.now, steam.saving]).toEqual([{ seconds: 32, flow: 1 }, "refused"]);
  change({ flow: 2 });
  await wait();
  expect([steam.now, steam.saving]).toEqual([{ seconds: 32, flow: 2 }, "saved"]);
});

test("of a list, what can't be read is left out", () => {
  const read = ({ name }: { readonly name?: unknown }) => (typeof name === "string" ? name : undefined);
  expect(readList([{ name: "Oat" }, 3, { name: 4 }], read)).toEqual(["Oat"]);
  expect(readList([{}], read)).toBeUndefined();
  expect(readList("Oat", read)).toBeUndefined();
});

test("a second one that's refused says so again", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  loads({ steam: { seconds: 31, flow: 1 } });
  station.commands.keep.mockResolvedValue({ type: "refused", reason: "no" });
  change({ seconds: 40 });
  await wait();
  expect(steam.saving).toBe("refused");
  change({ seconds: 41 });
  expect(steam.saving).toBe("saved");
  await vi.advanceTimersByTimeAsync(SEND_EVERY_MS);
  flush();
  expect([steam.now.seconds, steam.saving]).toEqual([31, "refused"]);
});

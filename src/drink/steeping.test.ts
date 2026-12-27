import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createSteeping, type Steeping } from "./steeping.ts";

const chime = vi.fn<() => void>();
let steeping: Steeping;
let dispose: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  chime.mockClear();
  steeping = createRoot((end) => {
    dispose = end;
    return createSteeping(chime);
  });
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
});
const pass = (seconds: number) => {
  vi.advanceTimersByTime(seconds * 1_000);
  flush();
};
const running = () => steeping.running.map(({ name, left }) => `${name} ${left}`);

test("the soonest is first, and chimes when it's ready", () => {
  steeping.start("Black", 240);
  pass(60);
  steeping.start("Green", 120);
  pass(1);
  expect(running()).toEqual(["Green 119", "Black 179"]);
  pass(119);
  expect(running()).toEqual(["Black 60"]);
  expect(steeping.ready.map(({ name }) => name)).toEqual(["Green"]);
  expect(chime).toHaveBeenCalledOnce();
  steeping.seen();
  flush();
  expect(steeping.ready).toEqual([]);
});

test("one that's taken out doesn't chime, and a double tap takes out one", () => {
  steeping.start("Green", 120);
  steeping.start("Black", 240);
  flush();
  steeping.takeOut(1);
  steeping.takeOut(2);
  flush();
  expect(running()).toEqual(["Black 240"]);
  pass(130);
  expect(chime).not.toHaveBeenCalled();
  steeping.takeOut(2);
  flush();
  expect(running()).toEqual([]);
  expect(vi.getTimerCount()).toBe(0);
});

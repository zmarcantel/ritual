import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createLimited, SEND_EVERY_MS } from "./limited.ts";

let sent: string[];
let dials: { time: number; flow: number };
let answer: () => Promise<unknown>;
let turn: (part: Partial<typeof dials>) => void;
beforeEach(() => {
  vi.useFakeTimers();
  sent = [];
  dials = { time: 0, flow: 0 };
  answer = async () => {};
  const send = createLimited(() => {
    sent.push(`${dials.time} ${dials.flow}`);
    return answer();
  });
  turn = (part) => {
    dials = { ...dials, ...part };
    send();
  };
});
afterEach(() => vi.useRealTimers());

test("the first is sent at once, and while a dial is turned only the latest, every so often", async () => {
  for (let time = 1; time <= 9; time++) {
    turn({ time });
    await vi.advanceTimersByTimeAsync(SEND_EVERY_MS / 4);
  }
  expect(sent).toEqual(["1 0", "4 0", "8 0"]);
  await vi.advanceTimersByTimeAsync(SEND_EVERY_MS * 3);
  expect(sent).toEqual(["1 0", "4 0", "8 0", "9 0"]);
  turn({ time: 10 });
  await vi.advanceTimersByTimeAsync(0);
  expect(sent.at(-1)).toBe("10 0");
});

test("of two dials that are turned one after the other, neither is lost", async () => {
  turn({ time: 1 });
  await vi.advanceTimersByTimeAsync(10);
  turn({ time: 2 });
  await vi.advanceTimersByTimeAsync(10);
  turn({ flow: 5 });
  await vi.advanceTimersByTimeAsync(SEND_EVERY_MS);
  expect(sent).toEqual(["1 0", "2 5"]);
});

test("nothing else is sent until there's an answer, and a mistake doesn't stop what comes after it", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  let fail!: (reason: Error) => void;
  answer = () => new Promise((_, reject) => (fail = reject));
  turn({ time: 1 });
  await vi.advanceTimersByTimeAsync(SEND_EVERY_MS * 2);
  turn({ time: 2 });
  turn({ time: 3 });
  await vi.advanceTimersByTimeAsync(SEND_EVERY_MS * 2);
  expect(sent).toEqual(["1 0"]);
  answer = async () => {};
  fail(new Error("oops"));
  await vi.advanceTimersByTimeAsync(0);
  expect(sent).toEqual(["1 0", "3 0"]);
});

test("when there's nothing to send, the next one doesn't have to wait", async () => {
  const values: string[] = [];
  let next: string | undefined;
  const send = createLimited(() => (next === undefined ? undefined : Promise.resolve(values.push(next))));
  send();
  await vi.advanceTimersByTimeAsync(0);
  next = "now";
  send();
  await vi.advanceTimersByTimeAsync(0);
  expect(values).toEqual(["now"]);
});

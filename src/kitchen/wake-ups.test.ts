import { expect, test } from "vitest";
import { WEEKDAYS, type WakeTime, type WakeUp, type WakeUpId } from "../station/rest.ts";
import { dayInWords, daysInWords, durationInWords, nextAt, nextWake, pastOnce, readOnce } from "./wake-ups.ts";

/** A Wednesday. */
const EVENING = new Date(2026, 11, 30, 21, 41);
const wakeUp = (part: Partial<WakeTime>): WakeUp => ({
  id: "one" as WakeUpId,
  at: 390,
  days: WEEKDAYS,
  isOn: true,
  staysOnFor: undefined,
  ...part,
});

test("the next time is the first that isn't over", () => {
  expect(nextAt(390, WEEKDAYS, EVENING)).toEqual(new Date(2026, 11, 31, 6, 30));
  expect(nextAt(1320, WEEKDAYS, EVENING)).toEqual(new Date(2026, 11, 30, 22, 0));
  // This very minute has begun, so that's for next week.
  expect(nextAt(1301, [3], new Date(2026, 11, 30, 21, 41, 5))).toEqual(new Date(2027, 0, 6, 21, 41));
  expect(nextAt(390, [], EVENING)).toBeUndefined();
});

test("the machine wakes at the soonest that's on", () => {
  const weekend = wakeUp({ at: 480, days: [6, 7] });
  expect(nextWake([weekend, wakeUp({ days: [1] })], EVENING)).toEqual(new Date(2027, 0, 2, 8, 0));
  expect(nextWake([weekend, wakeUp({ isOn: false })], EVENING)).toEqual(new Date(2027, 0, 2, 8, 0));
  expect(nextWake([wakeUp({ isOn: false })], EVENING)).toBeUndefined();
});

test("one for once goes when it's surely done, and when it no longer keeps the machine on", () => {
  const at = new Date(2026, 11, 31, 5, 0).getTime();
  const once = { all: [{ id: "one" as WakeUpId, at }] };
  const after = (minutes: number) => new Date(at + minutes * 60_000);
  expect(pastOnce(once, [wakeUp({})], after(1))).toEqual([]);
  expect(pastOnce(once, [wakeUp({})], after(3))).toEqual(once.all);
  expect(pastOnce(once, [wakeUp({ staysOnFor: 480 })], after(479))).toEqual([]);
  expect(pastOnce(once, [wakeUp({ staysOnFor: 480 })], after(481))).toEqual(once.all);
  expect(pastOnce(once, [wakeUp({ isOn: false })], after(999))).toEqual([]);
  // One that Decaid doesn't list may only be new.
  expect(pastOnce(once, [], after(-60))).toEqual([]);
  expect(pastOnce(once, [], after(3))).toEqual(once.all);
});

test("days and times are said as people do", () => {
  expect([WEEKDAYS, [5, 4, 3, 2, 1], [6, 7], [1, 3, 5], [2]].map((days) => daysInWords(days as never))).toEqual([
    "Every day",
    "Monday to Friday",
    "Weekend",
    "Mon, Wed, Fri",
    "Every Tuesday",
  ]);
  expect([30, 31, 33].map((day) => dayInWords(new Date(2026, 11, day, 6), EVENING))).toEqual([
    "today",
    "tomorrow",
    "on Saturday",
  ]);
  expect([45, 60, 90].map(durationInWords)).toEqual(["45min", "1h", "1h 30min"]);
});

test("whatever was kept can be read", () => {
  expect(readOnce({ all: [{ id: "one", at: 5 }, { id: 3 }, "what"] })).toEqual({ all: [{ id: "one", at: 5 }] });
  expect(readOnce({ all: "nothing" })).toEqual({ all: [] });
});

import { expect, test } from "vitest";
import { createSteady, isShotThere, milkIn, WAITING, weigh, weighAgain, type Weighing } from "./weighing.ts";

/** Readings ten times a second: each weight, and for how many seconds. */
function play(from: Weighing, ...weights: readonly (readonly [weight: number, seconds: number])[]): Weighing {
  const steady = createSteady();
  let at = 0;
  let now = from;
  for (const [weight, seconds] of weights) {
    for (let tick = 0; tick < seconds * 10; tick++) now = weigh(now, steady(weight + (tick % 2) / 10, (at += 100)));
  }
  return now;
}
/** Milk goes in at 20g each tick. */
const pouring = (from: number, to: number) =>
  Array.from({ length: Math.ceil((to - from) / 20) }, (_, index) => [Math.min(to, from + index * 20), 0.1] as const);

const PITCHER = 312;
const weighed = (grams: number, zero = 0) =>
  ({
    type: "weighed",
    zero: expect.closeTo(zero, 0),
    pitcher: expect.closeTo(PITCHER, 0),
    grams: expect.closeTo(grams, 0),
  }) as unknown;

test("something heavy is most likely the empty pitcher", () => {
  expect(play(WAITING, [0, 1], [PITCHER, 0.3])).toBe(WAITING);
  expect(play(WAITING, [0, 1], [PITCHER, 1])).toMatchObject({ type: "pitcher", pitcher: expect.closeTo(PITCHER, 0) });
  expect(play(WAITING, [0, 1], [12, 3])).toBe(WAITING);
});

test("if you just pour, the weight before the milk was the pitcher", () => {
  const state = play(WAITING, [0, 1], [PITCHER, 2], ...pouring(PITCHER, 442));
  expect(state.type).toBe("pouring");
  expect(milkIn(state, 390)).toBeCloseTo(78, 0);
  expect(play(state, [442, 1.5])).toEqual(weighed(130, PITCHER));
});

test("a pitcher that's zeroed first ends the same", () => {
  const zeroing: Weighing = { type: "zeroing", pitcher: PITCHER, from: PITCHER };
  expect(play(zeroing, [PITCHER, 1])).toBe(zeroing);
  expect(play(zeroing, [0, 1], ...pouring(0, 130), [130, 1.5])).toEqual(weighed(130));
});

test("zeroed on the scale itself, what comes next is milk", () => {
  const state = play(WAITING, [0, 1], [PITCHER, 2], [0, 2]);
  expect(state).toMatchObject({ type: "waiting", seen: expect.closeTo(PITCHER, 0) });
  expect(play(state, ...pouring(0, 130), [130, 1.5])).toEqual(weighed(130));
  // It was only lifted, and here it is again.
  expect(play(state, [PITCHER, 1])).toMatchObject({ type: "pouring", zero: expect.closeTo(PITCHER, 0) });
});

const POURED = { type: "weighed", zero: 0, pitcher: PITCHER, grams: 130 } as const;

test("the time follows more milk and less, but not a scale that isn't sure", () => {
  expect(play(POURED, [131.5, 3])).toBe(POURED);
  expect(play(POURED, [150, 0.4])).toBe(POURED);
  expect(play(POURED, [150, 1])).toEqual(weighed(150));
  expect(play(POURED, [0, 1])).toMatchObject({ type: "pouring", zero: 0 });
});

test("lifted, and put back", () => {
  expect(play(POURED, [-PITCHER, 0.8])).toBe(POURED);
  const lifted = play(POURED, [-PITCHER, 1.5]);
  expect(lifted).toMatchObject({ type: "lifted", grams: 130 });
  expect(play(lifted, [128, 1])).toEqual(weighed(128));
});

test("lifted right after pouring, before it was steady for long", () => {
  const poured = play({ type: "zeroing", pitcher: PITCHER, from: PITCHER }, [0, 1], ...pouring(0, 118), [118, 0.6]);
  expect(poured.type).toBe("pouring");
  expect(play(poured, [-PITCHER, 1.5])).toMatchObject({ type: "lifted", grams: expect.closeTo(118, 0) });
  // Poured back out, there's nothing to go by.
  expect(play(poured, [0, 0.5], [-PITCHER, 1.5])).toMatchObject({ type: "waiting" });
});

test("the scale may be zeroed while the pitcher is off", () => {
  const lifted = play(POURED, [-PITCHER, 1.5], [0, 1]);
  expect(lifted).toMatchObject({ type: "lifted", empty: 0, grams: 130 });
  expect(play(lifted, [PITCHER + 130, 1])).toEqual(weighed(130, PITCHER));
});

test("the finished shot isn't a pitcher, and taking the cup off isn't either", () => {
  const start = weighAgain(WAITING, 36);
  expect(play(start, [36, 5])).toBe(start);
  // The scale was zeroed with the cup on it.
  const gone = play(start, [36, 1], [-210, 1]);
  expect(gone).toMatchObject({ type: "waiting", empty: expect.closeTo(-210, 0) });
  expect(play(gone, [-210 + PITCHER, 1])).toMatchObject({ type: "pitcher", pitcher: expect.closeTo(PITCHER, 0) });
  expect(play(gone, [0, 1])).toMatchObject({ type: "waiting", empty: 0 });
  // The cup isn't there any more, and milk that's weighed again isn't the shot.
  const isIt = [start, gone, weighAgain(POURED, 130)].map((weighing) => isShotThere(weighing, 36.4));
  expect(isIt).toEqual([true, false, false]);
  expect(isShotThere(start, undefined)).toBe(false);
});

test("weighing again waits for something else", () => {
  const again = weighAgain(POURED, 130);
  expect(play(again, [130, 5])).toBe(again);
  expect(play(again, [130, 1], [0, 1])).toMatchObject({ type: "pouring", zero: expect.closeTo(0, 0) });
});

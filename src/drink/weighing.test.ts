import { expect, test } from "vitest";
import {
  afterZero,
  begin,
  createSteady,
  isShotThere,
  milkIn,
  underSpout,
  WAITING,
  weigh,
  weighAgain,
  type UnderSpout,
  type Weighing,
} from "./weighing.ts";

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
  expect(state).toMatchObject({ type: "waiting", seen: { pitcher: expect.closeTo(PITCHER, 0) } });
  expect(play(state, ...pouring(0, 130), [130, 1.5])).toEqual(weighed(130));
  // It was only lifted, and here it is again. Nobody has said yet that it's the pitcher.
  expect(play(state, [PITCHER, 1])).toMatchObject({ type: "pitcher", pitcher: expect.closeTo(PITCHER, 0) });
});

const POURED = { type: "weighed", zero: 0, pitcher: PITCHER, grams: 130 } as const;

test("the time follows more milk and less, but not a scale that isn't sure", () => {
  expect(play(POURED, [130.2, 3])).toBe(POURED);
  expect(play(POURED, [131.5, 0.2])).toBe(POURED);
  // A splash is shown, and the time doesn't go by it.
  const splashed = play(POURED, [131.5, 1]);
  expect(splashed).toMatchObject({ type: "weighed", grams: 130 });
  expect(milkIn(splashed, undefined)).toBeCloseTo(131.5, 0);
  const lifted = play(splashed, [-PITCHER, 1.5]);
  expect(lifted).toMatchObject({ type: "lifted", grams: 130 });
  expect(milkIn(lifted, undefined)).toBeCloseTo(131.5, 0);
  // Several add up.
  expect(play(splashed, [133, 1])).toEqual(weighed(133));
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
  const start = begin(36, 36.4);
  expect(play(start, [36, 5])).toBe(start);
  // The scale was zeroed with the cup on it.
  const gone = play(start, [36, 1], [-210, 1]);
  expect(gone).toMatchObject({ type: "waiting", empty: expect.closeTo(-210, 0) });
  expect(play(gone, [-210 + PITCHER, 2.1])).toMatchObject({ type: "pitcher", pitcher: expect.closeTo(PITCHER, 0) });
  expect(play(gone, [0, 1])).toMatchObject({ type: "waiting", empty: 0 });
  // The cup isn't there any more, and milk that's weighed again isn't the shot.
  expect([start, gone, weighAgain(POURED, 130), begin(130, 36.4)].map(isShotThere)).toEqual([
    true,
    false,
    false,
    false,
  ]);
});

/** The scale from a real kitchen: it was zeroed with a cup of 355g on it, and the pitcher weighs 201g. */
const OFF = -355.4;
const ON = OFF + 201;
const cupOff = begin(-20, 39.2);
const poured = (from: Weighing) => play(from, ...pouring(ON, ON + 185), [ON + 185, 2]);
const pitcherOn = { type: "pitcher", pitcher: expect.closeTo(201, 0) } as unknown;
const all = { type: "weighed", grams: expect.closeTo(185, 0) } as unknown;

test("while the scale is carried to the milk, its wobble is neither a pitcher nor milk", () => {
  const carried = play(cupOff, [OFF - 8, 0.6], [OFF + 25, 0.7], [OFF + 4, 0.3], [OFF + 30, 0.6], [OFF, 1.5]);
  expect(carried).toMatchObject({ type: "waiting" });
  const still = play(carried, [OFF, 2.1]);
  expect(still).toMatchObject({ type: "waiting", empty: expect.closeTo(OFF, 0), cup: expect.closeTo(394.6, 0) });
  const pitcher = play(still, [ON, 0.7]);
  expect(pitcher).toEqual(expect.objectContaining(pitcherOn));
  expect(poured(pitcher)).toEqual(expect.objectContaining(all));
});

test.for<[name: string, ...weights: (readonly [weight: number, seconds: number])[]]>([
  ["a touch", [ON, 1], [ON + 4, 0.2], [ON, 1]],
  ["a hand that lets go", [ON + 6, 0.8], [ON + 10, 0.3], [ON, 1]],
  ["the scale being moved with it", [ON, 1], [ON + 15, 0.3], [ON - 5, 0.3], [ON + 9, 0.3], [ON, 1]],
  ["being lifted and put back", [ON, 1], [OFF, 1], [ON, 1]],
])("the pitcher is still asked about after %s", ([, ...weights]) => {
  const state = play(play(cupOff, [OFF, 2.5]), ...weights);
  expect(state).toEqual(expect.objectContaining(pitcherOn));
  expect(poured(state)).toEqual(expect.objectContaining(all));
});

test("somebody who pours before the scale was still for long has the milk counted too", () => {
  expect(poured(play(cupOff, [OFF, 1], [ON, 0.8]))).toEqual(expect.objectContaining(all));
});

test("a pitcher that comes before the scale was still is asked about a bit later", () => {
  const early = play(cupOff, [OFF, 1], [ON, 1.5]);
  expect(early.type).toBe("waiting");
  expect(play(early, [ON, 2.1])).toEqual(expect.objectContaining(pitcherOn));
});

test("weighing again waits for something else", () => {
  const again = weighAgain(POURED, 130);
  expect(play(again, [130, 5])).toBe(again);
  expect(play(again, [130, 1], [0, 1])).toMatchObject({ type: "pouring", zero: expect.closeTo(0, 0) });
});

test("the cup that comes back isn't the pitcher, and then the pitcher is", () => {
  // Seen on a real scale. The cup and its coffee weigh 305g, and the pitcher 201g.
  const back = play(begin(44, 44.2), [44, 1], [-261, 2], [44, 3]);
  expect(isShotThere(back)).toBe(true);
  const pitcher = play(back, [-261, 2], [-60, 2]);
  expect(pitcher).toMatchObject({ type: "pitcher", pitcher: expect.closeTo(201, 0) });
  // Zeroed with the button on the scale. That's 60g more, and no milk.
  const zeroed = play(pitcher, [0, 1]);
  expect(zeroed).toMatchObject({ type: "pouring", zero: 0, pitcher: expect.closeTo(201, 0) });
  expect(play(zeroed, ...pouring(0, 175), [175, 1.5])).toMatchObject({
    type: "weighed",
    grams: expect.closeTo(175, 0),
  });
});

test("the cup that was lifted to get here isn't the pitcher either, when it comes back", () => {
  // The hand still has some of it when the milk begins.
  const start = begin(12, 44.2);
  expect(isShotThere(start)).toBe(false);
  const off = play(start, [-120, 0.2], [-261, 2]);
  expect(isShotThere(off)).toBe(false);
  expect(isShotThere(play(off, [44, 2]))).toBe(true);
  expect(play(off, [51, 2.1])).toMatchObject({ type: "pitcher", pitcher: expect.closeTo(312, 0) });
});

test("something else that was zeroed first doesn't count twice", () => {
  // Whatever weighs 305g was taken for the pitcher, and zeroed.
  const wrong = play({ type: "zeroing", pitcher: 305, from: 44 }, [0, 1], [-305, 2], [-104, 2]);
  expect(wrong).toMatchObject({ type: "pitcher", empty: expect.closeTo(-305, 0), pitcher: expect.closeTo(201, 0) });
  expect(weighAgain(wrong, -104)).toMatchObject({ empty: expect.closeTo(-305, 0) });
});

test("a pitcher that weighs something else than it was taken for is still noticed when it's lifted", () => {
  const wrong = { type: "weighed", zero: 0, pitcher: 507, grams: 130 } as const;
  expect(play(wrong, [-201, 1.5])).toMatchObject({ type: "lifted", pitcher: expect.closeTo(201, 0), grams: 130 });
});

test("the pitcher that was filled somewhere else is weighed at once", () => {
  const lifted = play({ type: "zeroing", pitcher: PITCHER, from: PITCHER }, [0, 1], [-PITCHER, 1.5]);
  expect(play(lifted, [150, 1])).toEqual(weighed(150));
});

test("an empty scale can be zeroed, and then it still waits for the pitcher", () => {
  const zeroed = play({ type: "zeroing", pitcher: 0, from: -261, cup: 305 }, [0, 1]);
  expect(zeroed).toMatchObject({ type: "waiting", empty: 0 });
  expect(isShotThere(play(zeroed, [305, 1]))).toBe(true);
  expect(play(zeroed, [PITCHER, 1])).toMatchObject({ type: "pitcher" });
});

const CUP = 150;
/** The scale was zeroed with the cup on it, and 36g of coffee came after that. */
const afterShot = begin(36, 36);
test.for<[name: string, what: UnderSpout, ...weights: (readonly [weight: number, seconds: number])[]]>([
  ["the finished shot", "finishedShot", [36, 2]],
  ["nothing, which is below 0 without the cup", "nothing", [36, 1], [-CUP, 2]],
  ["nothing, and zeroed again", "nothing", [36, 1], [-CUP, 2], [0, 2]],
  ["another cup, or a pitcher that nobody has poured into", "other", [36, 1], [-CUP, 2], [200 - CUP, 2]],
  ["milk", "pitcher", [36, 1], [-CUP, 2], [PITCHER - CUP, 2], [PITCHER - CUP + 130, 2]],
  ["nothing, because the pitcher was lifted", "nothing", [-CUP, 2], [PITCHER - CUP, 2], [PITCHER - 20, 2], [-CUP, 2]],
  ["another cup, after the pitcher", "other", [-CUP, 2], [PITCHER - CUP, 2], [PITCHER - 20, 2], [-CUP, 2], [50, 0.3]],
])("under the spout: %s", ([, what, ...weights]) => {
  expect(underSpout(play(afterShot, ...weights), weights.at(-1)![0])).toBe(what);
});

test("when the scale is zeroed for a shot that's stopped, the milk is still known, and so is the pitcher", () => {
  const full = PITCHER - CUP + 130;
  const milk = play(afterShot, [-CUP, 2], [PITCHER - CUP, 2], [full, 2]);
  const zeroed = play(afterZero(milk, full), [0, 2]);
  expect(milkIn(zeroed, 0)).toBeCloseTo(130, 0);
  expect(play(zeroed, [-PITCHER - 130, 2])).toMatchObject({ type: "lifted", grams: expect.closeTo(130, 0) });
  const empty = play(afterZero(play(afterShot, [-CUP, 2]), -CUP), [0, 2]);
  expect(play(empty, [PITCHER, 2], [PITCHER + 130, 2])).toEqual(weighed(130, PITCHER));
});

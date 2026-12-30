import { expect, test, vi } from "vitest";
import { makeRoom, MOST_SURFACES, type Display, type Mac } from "./window-server.ts";

const TOO_MANY = MOST_SURFACES + 1;
function macWith(counts: readonly (number | undefined)[], displays: readonly (Display | undefined)[] = []) {
  const [nextCount, nextDisplay] = [counts.values(), displays.values()];
  return {
    countSurfaces: vi.fn<Mac["countSurfaces"]>(async () => nextCount.next().value ?? undefined),
    display: vi.fn<Mac["display"]>(async () => nextDisplay.next().value ?? undefined),
    wakeDisplay: vi.fn<Mac["wakeDisplay"]>(async () => {}),
    sleepDisplay: vi.fn<Mac["sleepDisplay"]>(async () => {}),
  };
}
const asleep: Display = { isAsleep: true, untouchedFor: 600 };

test.for([200, MOST_SURFACES, undefined])("with %s pictures, the display is left alone", async (count) => {
  const mac = macWith([count]);
  await makeRoom(mac);
  expect(mac.wakeDisplay).not.toHaveBeenCalled();
  expect(mac.sleepDisplay).not.toHaveBeenCalled();
});

test("with too many, the display wakes up for a moment, and goes back to sleep", async () => {
  const mac = macWith([TOO_MANY, 200], [asleep, { isAsleep: false, untouchedFor: 603 }]);
  await makeRoom(mac);
  expect(mac.wakeDisplay).toHaveBeenCalledOnce();
  expect(mac.sleepDisplay).toHaveBeenCalledOnce();
});

test("it stays on if it was on, if somebody came to the Mac, or if the Mac doesn't say", async () => {
  for (const displays of [
    [
      { isAsleep: false, untouchedFor: 20 },
      { isAsleep: false, untouchedFor: 23 },
    ],
    [asleep, { isAsleep: false, untouchedFor: 1 }],
    [undefined, undefined],
  ]) {
    const mac = macWith([TOO_MANY, 200], displays);
    await makeRoom(mac);
    expect(mac.wakeDisplay).toHaveBeenCalledOnce();
    expect(mac.sleepDisplay).not.toHaveBeenCalled();
  }
});

test("if waking it doesn't help, the tests stop, and the display still goes back to sleep", async () => {
  const mac = macWith([TOO_MANY, TOO_MANY], [asleep, { isAsleep: false, untouchedFor: 603 }]);
  await expect(makeRoom(mac)).rejects.toThrow("More could crash it");
  expect(mac.sleepDisplay).toHaveBeenCalledOnce();
});

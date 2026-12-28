import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation } from "../../test/fake-station.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import type { Photo, PhotoId } from "../station/photos.ts";
import type { Download } from "./download.ts";
import { AT_A_TIME, createGatherings, type Gatherings } from "./gathering.ts";
import { addressOf, PAINTINGS, paintingsAfter } from "./paintings.ts";

const DAY = 24 * 60 * 60_000;
const NOW = new Date(2026, 11, 30, 21, 41).getTime();
let dispose = () => {};
beforeEach(() => void vi.useFakeTimers({ now: NOW }));
afterEach(() => {
  dispose();
  vi.useRealTimers();
});

const PICTURE = { type: "picture", blob: new Blob(["one"]) } as const;
type Get = (address: string) => Promise<Download>;

/** Decaid keeps what's added, and `get` stands in for the internet. */
async function start(get: Get, kept: { readonly [name: string]: object } = {}) {
  const station = createFakeStation({
    machine: { readings: { state: { type: "sleeping" } } },
    store: { all: kept },
  });
  const have = { paintings: new Map<PhotoId, string>(), linked: new Map<PhotoId, string>() };
  const kind = () => (kitchen.screensaver.now.shows === "link" ? "linked" : "paintings");
  const tell = () => station.change({ [kind()]: { all: [...have[kind()].keys()] } });
  let count = 0;
  station.commands.addPhoto.mockImplementation(async ({ small }) => {
    const same = [...have[kind()]].find(([, known]) => known === small)?.[0];
    if (same) return { type: "alreadyHere", id: same };
    const id = `photo ${++count}` as PhotoId;
    have[kind()].set(id, small);
    tell();
    return { type: "added", id };
  });
  station.commands.removePhoto.mockImplementation(async (id) => {
    have[kind()].delete(id);
    tell();
    return { type: "done" };
  });
  const asked = vi.fn<Get>(get);
  // What a picture is made smaller to only has to tell it from the others.
  const shrink = async (blob: Blob): Promise<Photo> => ({ large: "", small: await blob.text() });
  let kitchen!: Kitchen;
  let gatherings!: Gatherings;
  dispose = createRoot((end) => {
    kitchen = createKitchen(station);
    gatherings = createGatherings(station, kitchen, asked, shrink);
    return end;
  });
  await settle();
  return { station, kitchen, gatherings, asked, have };
}
async function settle(ms = 0) {
  await vi.advanceTimersByTimeAsync(ms);
  flush();
}
const each: Get = async (address) => ({ type: "picture", blob: new Blob([address]) });
const titles = (kitchen: Kitchen) =>
  kitchen.paintings.now.shown.map(({ painting }) => PAINTINGS.findIndex(({ id }) => id === painting));
const range = (from: number, to: number) => Array.from({ length: to - from }, (_, index) => from + index);

test("every painting is there once, and they go around", () => {
  expect(new Set(PAINTINGS.map(({ id }) => id)).size).toBe(PAINTINGS.length);
  expect(new Set(PAINTINGS.map(addressOf)).size).toBe(PAINTINGS.length);
  expect(paintingsAfter(PAINTINGS[18]!.id, [PAINTINGS[19]!.id], 2)).toEqual([PAINTINGS[0], PAINTINGS[1]]);
});

test("ten at a time, then the next ten, and the old ones go", async () => {
  const { gatherings, kitchen, have, asked } = await start(each, { screensaver: { shows: "paintings" } });
  await settle(DAY);
  // Nobody has asked for any.
  expect(asked).not.toHaveBeenCalled();
  await gatherings.paintings.renew();
  await settle();
  expect(titles(kitchen)).toEqual(range(0, 10));
  expect(have.paintings.size).toBe(10);
  await gatherings.paintings.renew();
  await settle();
  expect(titles(kitchen)).toEqual(range(10, 20));
  expect(have.paintings.size).toBe(10);
  expect(gatherings.paintings).toMatchObject({ count: undefined, problem: undefined });
});

test("new ones come by themselves after a week, and only while the machine sleeps", async () => {
  const { gatherings, kitchen, station } = await start(each, { screensaver: { shows: "paintings" } });
  await gatherings.paintings.renew();
  station.change({ machine: { readings: { state: { type: "ready" } } } });
  await settle(7 * DAY);
  expect(titles(kitchen)).toEqual(range(0, 10));
  station.change({ machine: { readings: { state: { type: "sleeping" } } } });
  await settle(11 * 60_000);
  expect(titles(kitchen)).toEqual(range(10, 20));
});

test("without the internet the old ones stay, and it tries again an hour later", async () => {
  let isThere = true;
  const { gatherings, kitchen, asked, have } = await start(
    async (address) => (isThere ? each(address) : { type: "unreachable" }),
    { screensaver: { shows: "paintings", newEvery: 1 } },
  );
  await gatherings.paintings.renew();
  isThere = false;
  await settle(DAY);
  expect(gatherings.paintings.problem).toBe("unreachable");
  expect(titles(kitchen)).toEqual(range(0, 10));
  expect(have.paintings.size).toBe(10);
  // It gives up after three, and doesn't ask all night.
  expect(asked).toHaveBeenCalledTimes(AT_A_TIME + 3);
  await settle(30 * 60_000);
  expect(asked).toHaveBeenCalledTimes(AT_A_TIME + 3);
  isThere = true;
  await settle(40 * 60_000);
  expect(titles(kitchen)).toEqual(range(10, 20));
});

test("a hidden painting is gone, and doesn't come back until somebody allows it", async () => {
  const { gatherings, kitchen, have } = await start(each, { screensaver: { shows: "paintings" } });
  await gatherings.paintings.renew();
  await settle();
  await gatherings.paintings.hide(PAINTINGS[3]!.id);
  await settle();
  expect(titles(kitchen)).not.toContain(3);
  expect(have.paintings.size).toBe(9);
  await gatherings.paintings.renew();
  await gatherings.paintings.renew();
  await settle();
  // The first of the next round are in there again, but not this one.
  expect(titles(kitchen)).toContain(2);
  expect(titles(kitchen)).not.toContain(3);
  gatherings.paintings.showAllAgain();
  await settle();
  expect(kitchen.paintings.now.hidden).toEqual([]);
});

test("one that's hidden while new ones come isn't among them", async () => {
  const { gatherings, kitchen, have } = await start(each, { screensaver: { shows: "paintings" } });
  const renewing = gatherings.paintings.renew();
  await gatherings.paintings.hide(PAINTINGS[0]!.id);
  await renewing;
  await settle();
  expect(titles(kitchen)).toEqual(range(1, 10));
  expect(have.paintings.size).toBe(9);
});

test("a link can give another picture each time, or always the same", async () => {
  let number = 0;
  const { gatherings, kitchen, asked, have } = await start(
    async (address) =>
      address.includes("same") ? PICTURE : { type: "picture", blob: new Blob([`${address} ${++number}`]) },
    { screensaver: { shows: "link" } },
  );
  await gatherings.link.renew("example.com/random");
  await settle();
  expect(kitchen.link.now).toEqual({ since: NOW, address: "https://example.com/random" });
  expect(have.linked.size).toBe(AT_A_TIME);

  asked.mockClear();
  await gatherings.link.renew("http://example.com/same.jpg");
  await settle();
  expect(asked).toHaveBeenCalledTimes(3);
  expect([...have.linked.values()]).toEqual(["one"]);
  // The very same one again is still there after that.
  await gatherings.link.renew();
  await settle();
  expect([...have.linked.values()]).toEqual(["one"]);
});

test("a link that doesn't work changes nothing", async () => {
  const { gatherings, kitchen, asked, have } = await start(
    async (address) => (address.includes("good") ? PICTURE : { type: "notShared" }),
    { screensaver: { shows: "link" } },
  );
  await gatherings.link.renew("https://good.example/");
  await gatherings.link.renew("https://bad.example/");
  await settle();
  expect(gatherings.link.problem).toBe("notShared");
  expect(kitchen.link.now.address).toBe("https://good.example/");
  expect(have.linked.size).toBe(1);
  asked.mockClear();
  for (const text of ["", "not a link", "javascript:alert(1)", "file:///etc/hosts"]) {
    await gatherings.link.renew(text);
    await settle();
    expect(gatherings.link.problem).toBe("notALink");
  }
  expect(asked).not.toHaveBeenCalled();
});

// The answers are as Proud Mary's and Equator's shops gave them on 2027-01-01.

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { photosOfCoffee, photosOnPages } from "./shops.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const photo = (name: string) => `https://cdn.shopify.com/s/files/1/${name}?v=1`;
const wide = (name: string) => `${photo(name)}&width=1200`;
const SHOPS: Readonly<Record<string, unknown>> = {
  "https://www.harbor.example/products/kieni.json": {
    product: { title: "Kieni", images: [{ src: photo("front.png") }, { src: photo("notes.png") }] },
  },
  "https://shop.example/products/harbor-kieni.json": { product: { images: [{ src: photo("other.png") }] } },
  "https://bare.example/products/kieni.json": { product: { images: [] } },
  "https://odd.example/products/kieni.json": null,
};
function shops(): string[] {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    return url in SHOPS ? Response.json(SHOPS[url]) : new Response("<html>", { status: 404 });
  });
  return asked;
}
const find = (...pages: readonly string[]) => photosOnPages(pages, new AbortController().signal);

test("a shop says which photos it has, wherever its page was found", async () => {
  const asked = shops();
  const photos = { site: "harbor.example", addresses: [wide("front.png"), wide("notes.png")] };
  for (const page of [
    "products/kieni",
    "collections/all/products/kieni?variant=1",
    "products/kieni.oembed",
    "coffees/kieni/",
  ])
    expect(await find(`https://www.harbor.example/${page}`)).toEqual(photos);
  expect(new Set(asked)).toEqual(new Set(["https://www.harbor.example/products/kieni.json"]));
});

test("the front at every shop comes before the rest", async () => {
  shops();
  expect(
    await find(
      "https://gone.example/products/kieni",
      "https://www.harbor.example/products/kieni",
      "https://shop.example/products/harbor-kieni",
    ),
  ).toEqual({ site: "harbor.example", addresses: [wide("front.png"), wide("other.png"), wide("notes.png")] });
});

test("without a shop that says it, there's nothing", async () => {
  const asked = shops();
  expect(await find()).toBeUndefined();
  expect(await find("https://harbor.example/", "https://decaid.local/products/kieni")).toBeUndefined();
  expect(asked).toEqual([]);
  for (const host of ["gone", "bare", "odd"])
    expect(await find(`https://${host}.example/products/kieni`)).toBeUndefined();
});

test("once one shop has answered, a slow one isn't waited for long", async () => {
  vi.stubGlobal("fetch", async (url: string, { signal }: { signal: AbortSignal }) => {
    if (url in SHOPS) return Response.json(SHOPS[url]);
    return new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("Stopped"))));
  });
  const found = find("https://slow.example/products/kieni", "https://shop.example/products/harbor-kieni");
  await vi.advanceTimersByTimeAsync(500);
  expect(await found).toEqual({ site: "shop.example", addresses: [wide("other.png")] });
});

test("a shop that says nothing isn't waited for", async () => {
  vi.stubGlobal(
    "fetch",
    (_: string, { signal }: { signal: AbortSignal }) =>
      new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("Stopped")))),
  );
  const found = find("https://harbor.example/products/kieni");
  await vi.advanceTimersByTimeAsync(6_000);
  expect(await found).toBeUndefined();
  const closed = new AbortController();
  const stopped = photosOnPages(["https://harbor.example/products/kieni"], closed.signal);
  closed.abort();
  expect(await stopped).toBeUndefined();
});

/** What a shop has, as its titles. Each has two photos, which are called after it. */
function sells(...titles: readonly string[]): string[] {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    const page = Number(new URL(url).searchParams.get("page"));
    const images = (title: string) => [
      { src: photo(`${title}-1`) },
      { src: photo(`${title}-2`) },
      { src: photo(`${title}-3`) },
    ];
    const products = titles.slice((page - 1) * 250, page * 250).map((title) => ({ title, images: images(title) }));
    return Response.json({ products });
  });
  return asked;
}
const sold = async (name: string, roaster = "Harbor") => {
  const found = await photosOfCoffee(
    ["https://www.harbor.example/shop"],
    { roaster, name },
    new AbortController().signal,
  );
  return found?.addresses.map((address) => decodeURIComponent(new URL(address).pathname.split("/").pop()!));
};

// The titles are as in the shops of Stumptown, Equator, Verve, Sey and Methodical.
test.for([
  ["Hair Bender", ["Ground Hair Bender", "Hair Bender", "Hair Bender Nitro Cold Brew"], "Hair Bender"],
  ["Eye of the Tiger", ["Decaf Eye of the Tiger Espresso", "Eye of the Tiger Espresso"], "Eye of the Tiger Espresso"],
  [
    "Streetlevel Espresso",
    ["Streetlevel Cafe Candle", "Streetlevel Craft Instant Coffee", "Streetlevel"],
    "Streetlevel",
  ],
  ["La Chorréra", ["2026 Victor Bonilla; La Chorrera, New Season"], "2026 Victor Bonilla; La Chorrera, New Season"],
  ["Gift", ["Gift Card Blend", "Gift"], "Gift"],
] as const)("%s is found among %j", async ([name, titles, best]) => {
  sells(...titles);
  expect((await sold(name))?.slice(0, 2)).toEqual([`${best}-1`, `${best}-2`]);
});

test("another that fits comes before a third photo", async () => {
  sells("Decaf Kieni", "Kieni");
  expect(await sold("Kieni")).toEqual(["Kieni-1", "Kieni-2", "Decaf Kieni-1", "Kieni-3"]);
});

test("a coffee that the shop doesn't have isn't guessed", async () => {
  sells("Kieni Mug", "Kieni Subscription", "Huila");
  for (const name of ["Kieni", "Huila Washed", ""]) expect(await sold(name)).toBeUndefined();
});

test("a shop with a lot is asked for all of it, and only once", async () => {
  const asked = sells(...Array.from({ length: 250 }, (_, at) => `Kieni Lot ${at}`), "Kieni");
  expect((await sold("Kieni"))?.[0]).toBe("Kieni-1");
  expect(asked).toEqual([1, 2].map((page) => `https://www.harbor.example/products.json?limit=250&page=${page}`));
});

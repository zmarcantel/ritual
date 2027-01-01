// The answers are as Proud Mary's and Equator's shops gave them on 2027-01-01.

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { photosInShops } from "./shops.ts";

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
const find = (...pages: readonly string[]) => photosInShops(pages, new AbortController().signal);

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
  const stopped = photosInShops(["https://harbor.example/products/kieni"], closed.signal);
  closed.abort();
  expect(await stopped).toBeUndefined();
});

// Most roasters' shops run on Shopify, which tells any page on the web what's for sale, and which photos it has. That takes a fraction of
// a second, and an AI that searches and opens pages takes many. It also often doesn't see the photos, because pages only load them later.

import type { CoffeeNames } from "../station/coffees.ts";
import { MOST_PHOTOS, siteOf, webAddress, type PhotosOnWeb } from "./answer.ts";

const PATIENCE_MS = 6_000;
/** For the others, once one has answered: most do at about the same time. */
const PATIENCE_FOR_REST_MS = 500;
/** In pixels. Originals can be many megabytes. */
const WIDTH = "1200";

/** As much of a product as is needed. Anything can be missing, because it's somebody else's. */
interface Product {
  readonly title?: unknown;
  readonly images?: readonly { readonly src?: unknown }[];
}

/** The photos of a coffee in the shops at these addresses, by its name. */
export async function photosOfCoffee(
  shops: readonly string[],
  names: CoffeeNames,
  signal: AbortSignal,
): Promise<PhotosOnWeb | undefined> {
  const origins = [...new Set(shops.flatMap((shop) => webAddress(shop)?.origin ?? []))];
  const [found] = await askAll(origins, signal, async (origin, stopped) => {
    const fitting = bestFirst(await productsOf(origin, stopped), names);
    const [best = [], ...others] = fitting.map(photosOf).filter((photos) => photos.length > 0);
    // Another that fits too is likelier to be wanted than a third photo of this one.
    const addresses = [...best.slice(0, 2), ...others.flatMap((photos) => photos.slice(0, 1)), ...best.slice(2)];
    return photosAtSite(new URL(origin), addresses);
  });
  return found;
}

/** The photos of a product that's on these pages. The first of every shop comes before the second of any: that's usually the front. */
export async function photosOnPages(pages: readonly string[], signal: AbortSignal): Promise<PhotosOnWeb | undefined> {
  const all = await askAll(pages, signal, async (page, stopped) => {
    const url = webAddress(page);
    // Some shops have their own addresses for pages, such as "/coffees/blends/kieni", and the usual one still answers.
    const product = url && /\/([^/]+)\/?$/.exec(url.pathname)?.[1]?.replace(/\.\w+$/, "");
    if (!product) return undefined;
    const answer = (await ask(`${url.origin}/products/${product}.json`, stopped)) as { product?: Product } | null;
    return photosAtSite(url, photosOf(answer?.product ?? {}));
  });
  const [best] = all;
  if (!best) return undefined;
  const firsts = all.flatMap(({ addresses }) => addresses.slice(0, 1));
  const addresses = [...new Set([...firsts, ...all.flatMap((shop) => shop.addresses)])].slice(0, MOST_PHOTOS);
  return { site: best.site, addresses };
}

/** What the shops say, in the order of `all`, without those that say nothing or take much longer than another. */
async function askAll<Found>(
  all: readonly string[],
  signal: AbortSignal,
  askOne: (one: string, signal: AbortSignal) => Promise<Found | undefined>,
): Promise<readonly Found[]> {
  const gaveUp = new AbortController();
  const giveUp = () => gaveUp.abort();
  const timers = [setTimeout(giveUp, PATIENCE_MS)];
  signal.addEventListener("abort", giveUp);
  const answers = await Promise.all(
    all.map(async (one) => {
      // Another kind of shop, or one that doesn't tell, is no mistake.
      const found = await askOne(one, gaveUp.signal).catch(() => undefined);
      if (found) timers.push(setTimeout(giveUp, PATIENCE_FOR_REST_MS));
      return found;
    }),
  );
  timers.forEach(clearTimeout);
  signal.removeEventListener("abort", giveUp);
  return answers.filter((found) => found !== undefined);
}

async function ask(address: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(address, { credentials: "omit", referrerPolicy: "no-referrer", signal });
  return response.json();
}

/** A shop gives no more than this at once. */
const AT_ONCE = 250;
const MOST_LISTS = 4;
async function productsOf(origin: string, signal: AbortSignal): Promise<readonly Product[]> {
  const all: Product[] = [];
  for (let page = 1; page <= MOST_LISTS; page += 1) {
    const address = `${origin}/products.json?limit=${AT_ONCE}&page=${page}`;
    const { products = [] } = (await ask(address, signal)) as { products?: readonly Product[] };
    all.push(...products);
    if (products.length < AT_ONCE) break;
  }
  return all;
}

function photosOf({ images = [] }: Product): readonly string[] {
  return images.flatMap(({ src }) => {
    const photo = webAddress(src);
    if (!photo) return [];
    photo.searchParams.set("width", WIDTH);
    return photo.href;
  });
}
const photosAtSite = (site: URL, addresses: readonly string[]): PhotosOnWeb | undefined =>
  addresses.length > 0 ? { site: siteOf(site), addresses: addresses.slice(0, MOST_PHOTOS) } : undefined;

/** On a bag or in a shop, but not always in both. */
const SAYS_LITTLE = new Set(
  "a and the of by coffee coffees roasters espresso blend organic whole bean beans".split(" "),
);
/** A shop sells more with the coffee's name on it than its bag. */
const NOT_A_BAG = new Set(
  (
    "subscription gift card instant capsule capsules pod pods sachet sachets steeped cometeer nitro cold bundle sampler " +
    "pack packs kit mug candle shirt tee sweatshirt sweater jumper hoodie hat tote poster sticker"
  ).split(" "),
);
const wordsIn = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\p{M}'’]/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== "");

/** Those with the coffee's whole name in theirs. The best says the least besides, so "Kieni" comes before "Decaf Kieni". */
function bestFirst(products: readonly Product[], { roaster, name }: CoffeeNames): readonly Product[] {
  const asked = wordsIn(name ?? "");
  const telling = asked.filter((word) => !SAYS_LITTLE.has(word));
  const needed = telling.length > 0 ? telling : asked;
  if (needed.length === 0) return [];
  const known = new Set([...asked, ...wordsIn(roaster ?? ""), ...SAYS_LITTLE]);
  return products
    .flatMap((product) => {
      const title = typeof product.title === "string" ? wordsIn(product.title) : [];
      const more = title.filter((word) => !known.has(word));
      const fits = needed.every((word) => title.includes(word)) && !more.some((word) => NOT_A_BAG.has(word));
      return fits ? { product, more: more.length } : [];
    })
    .sort((a, b) => a.more - b.more)
    .map(({ product }) => product);
}

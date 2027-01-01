// Most roasters' shops run on Shopify, which tells any page on the web which photos a product has. That takes a fraction of a second, and
// an AI that opens the page takes many. It also often doesn't see the photos, because the page only loads them later.

import { MOST_PHOTOS, siteOf, webAddress, type PhotosOnWeb } from "./answer.ts";

const PATIENCE_MS = 6_000;
/** In pixels. Originals can be many megabytes. */
const WIDTH = "1200";

/** The photos of a product that's on these pages. The first of every shop comes before the second of any: that's usually the front. */
export async function photosInShops(pages: readonly string[], signal: AbortSignal): Promise<PhotosOnWeb | undefined> {
  const shops = await Promise.all(pages.map((page) => photosAt(page, signal)));
  const all = shops.filter((shop) => shop !== undefined);
  const [best] = all;
  if (!best) return undefined;
  const firsts = all.flatMap(({ addresses }) => addresses.slice(0, 1));
  const addresses = [...new Set([...firsts, ...all.flatMap((shop) => shop.addresses)])].slice(0, MOST_PHOTOS);
  return { site: best.site, addresses };
}

async function photosAt(page: string, signal: AbortSignal): Promise<PhotosOnWeb | undefined> {
  const url = webAddress(page);
  // Some shops have their own addresses for pages, such as "/coffees/blends/kieni", and the usual one still answers.
  const product = url && /\/([^/]+)\/?$/.exec(url.pathname)?.[1]?.replace(/\.\w+$/, "");
  if (!product) return undefined;
  const gaveUp = new AbortController();
  const giveUp = () => gaveUp.abort();
  const timer = setTimeout(giveUp, PATIENCE_MS);
  signal.addEventListener("abort", giveUp);
  try {
    const response = await fetch(`${url.origin}/products/${product}.json`, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: gaveUp.signal,
    });
    const answer = (await response.json()) as { product?: { images?: readonly { src?: unknown }[] } } | null;
    const addresses = (answer?.product?.images ?? []).flatMap(({ src }) => {
      const photo = webAddress(src);
      if (!photo) return [];
      photo.searchParams.set("width", WIDTH);
      return photo.href;
    });
    return addresses.length > 0 ? { site: siteOf(url), addresses } : undefined;
  } catch {
    // Another kind of shop, or one that doesn't tell.
    return undefined;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", giveUp);
  }
}

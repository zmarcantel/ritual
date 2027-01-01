// Reads what an AI said about a bag. It came through somebody's clipboard, so it can be anything.

import { ROAST_LEVELS } from "../drink/known-words.ts";
import { readLook, type BagLook } from "../station/bag-look.ts";
import { isQuestion } from "./question.ts";

/** The answer that's asked for. */
export interface Answered {
  readonly ritual: unknown;
  readonly photo: unknown;
  readonly roaster: unknown;
  readonly name: unknown;
  readonly country: unknown;
  readonly region: unknown;
  readonly variety: unknown;
  readonly process: unknown;
  readonly roastLevel: unknown;
  readonly roastDate: unknown;
  readonly weightGrams: unknown;
  readonly tastingNotes: unknown;
  readonly fromWeb: unknown;
}

/** What's known about a bag and the coffee in it. What isn't known is `undefined`. */
export interface BagFacts {
  readonly roaster: string | undefined;
  readonly name: string | undefined;
  /** Such as "2026-12-18". */
  readonly roastedOn: string | undefined;
  /** In grams. */
  readonly size: number | undefined;
  readonly country: string | undefined;
  readonly processing: string | undefined;
  readonly roastLevel: string | undefined;
  readonly notes: string | undefined;
  readonly region: string | undefined;
  /** With commas between them. */
  readonly variety: string | undefined;
}
export type BagField = keyof BagFacts;

export interface ReadBag {
  readonly facts: BagFacts;
  /** What wasn't on the bag. */
  readonly fromWeb: ReadonlySet<BagField>;
  /** If that was asked for too. */
  readonly look: BagLook | undefined;
}

export type BagAnswer =
  | { readonly type: "bag"; readonly bag: ReadBag }
  /** Why there's no bag in it. */
  | { readonly type: "isQuestion" | "noBag" | "noPhoto" | "nothingKnown" };

/** What each is called in the answer. */
const NAMES = {
  roaster: "roaster",
  name: "name",
  roastedOn: "roastDate",
  size: "weightGrams",
  country: "country",
  processing: "process",
  roastLevel: "roastLevel",
  notes: "tastingNotes",
  region: "region",
  variety: "variety",
} as const satisfies Record<BagField, keyof Answered>;

export function readAnswer(text: string): BagAnswer {
  if (isQuestion(text)) return { type: "isQuestion" };
  const answer = objectIn(text);
  if (!answer) return { type: "noBag" };
  if (answer.photo === false) return { type: "noPhoto" };
  const facts: BagFacts = {
    roaster: textIn(answer.roaster),
    name: textIn(answer.name),
    roastedOn: dayIn(answer.roastDate),
    size: gramsIn(answer.weightGrams),
    country: listIn(answer.country),
    processing: listIn(answer.process),
    roastLevel: levelIn(answer.roastLevel),
    notes: listIn(answer.tastingNotes),
    region: listIn(answer.region),
    variety: listIn(answer.variety),
  };
  const fields = Object.keys(NAMES) as BagField[];
  if (fields.every((field) => facts[field] === undefined)) return { type: "nothingKnown" };
  const web: readonly unknown[] = Array.isArray(answer.fromWeb) ? answer.fromWeb : [];
  const fromWeb = new Set(fields.filter((field) => web.includes(NAMES[field])));
  return { type: "bag", bag: { facts, fromWeb, look: readLook(answer.look) } };
}

/** The answer to the question for the picture alone. */
export const readLookAnswer = (text: string): BagLook | undefined => readLook(objectIn(text));

/** Photos of a bag on the web, the best first. */
export interface PhotosOnWeb {
  /** The site that has them, such as "airshipcoffee.com". */
  readonly site: string | undefined;
  readonly addresses: readonly string[];
}
export const MOST_PHOTOS = 4;

/** An AI read this on somebody else's page, so it mustn't lead to anything on this network. */
export function webAddress(value: unknown): URL | undefined {
  if (typeof value !== "string") return undefined;
  // Many shops leave "https:" out, and some still say "http:" while they have both.
  const url = urlIn(value.trim().replace(/^(?:http:)?\/\//i, "https://"));
  if (!url) return undefined;
  const isPublic =
    /\.[a-z][a-z0-9-]*$/i.test(url.hostname) && !/\.(?:local|lan|home|internal|arpa)$/i.test(url.hostname);
  return url.protocol === "https:" && url.port === "" && url.username === "" && isPublic ? url : undefined;
}

function urlIn(text: string): URL | undefined {
  try {
    return new URL(text);
  } catch {
    return undefined;
  }
}

export function readPhotosAnswer(text: string): PhotosOnWeb {
  const answer = objectIn(text);
  const images: readonly unknown[] = Array.isArray(answer?.images) ? answer.images : [];
  const addresses = [...new Set(images.flatMap((image) => webAddress(image)?.href ?? []))];
  const page = webAddress(answer?.page);
  return { site: page && siteOf(page), addresses: addresses.slice(0, MOST_PHOTOS) };
}
export const siteOf = ({ hostname }: URL): string => hostname.replace(/^www\./, "");

const MOST_PLACES = 4;
/** Shops, or the pages in them that sell a coffee, the likeliest first. */
export function readPlacesAnswer(text: string, of: "shops" | "pages"): readonly string[] {
  const places = objectIn(text)?.[of];
  const all: readonly unknown[] = Array.isArray(places) ? places : [];
  return [...new Set(all.flatMap((place) => webAddress(place)?.href ?? []))].slice(0, MOST_PLACES);
}

/** From the first brace to the last, whatever is around it. */
function objectIn(text: string):
  | (Partial<Answered> & {
      readonly look?: unknown;
      readonly shops?: unknown;
      readonly pages?: unknown;
      readonly page?: unknown;
      readonly images?: unknown;
    })
  | undefined {
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  // On its way through a phone, a quote can become a curly one.
  const plain = json.replace(/[“”„]/g, '"').replace(/\u00a0/g, " ");
  for (const each of [json, plain, plain.replace(/,(\s*[}\]])/g, "$1")]) {
    try {
      const value: unknown = JSON.parse(each);
      if (typeof value === "object" && value !== null && !Array.isArray(value)) return value;
    } catch {
      // The next one may do.
    }
  }
  return undefined;
}

const LONGEST = 300;
function textIn(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return value.replace(/\s+/g, " ").trim().slice(0, LONGEST) || undefined;
}
/** One text, or a list of them. */
function listIn(value: unknown): string | undefined {
  const all: readonly unknown[] = Array.isArray(value) ? value : [value];
  return textIn(all.flatMap((each) => textIn(each) ?? []).join(", "));
}
const levelIn = (value: unknown) => ROAST_LEVELS.find((level) => level.toLowerCase() === textIn(value)?.toLowerCase());

const HEAVIEST_BAG = 10_000;
const gramsIn = (value: unknown) =>
  typeof value === "number" && value > 0 && value <= HEAVIEST_BAG ? Math.round(value) : undefined;

/** Only a day that there is: "2026-02-31" would become one in March. */
function dayIn(value: unknown): string | undefined {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d$/.test(value)) return undefined;
  const at = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(value) ? value : undefined;
}

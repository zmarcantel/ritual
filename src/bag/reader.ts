// Reads a bag by itself, once somebody has connected an AI.

import { createContext, createSignal, useContext } from "solid-js";
import { dateText } from "../screens/grams.ts";
import type { BagLook } from "../station/bag-look.ts";
import type { CoffeeNames } from "../station/coffees.ts";
import {
  AIS,
  modelOf,
  readWith,
  type AiAnswer,
  type AiId,
  type AiProblem,
  type AiRequest,
  type ModelId,
} from "./ais.ts";
import { createKeySafe, type Kept, type KeySafe } from "./key-safe.ts";
import { readLookAnswer, readPhotosAnswer, readPlacesAnswer, type PhotosOnWeb } from "./answer.ts";
import { lookQuestionFor, pagesQuestionFor, photosQuestionFor, questionFor, shopsQuestionFor } from "./question.ts";
import { photosOfCoffee, photosOnPages } from "./shops.ts";

export interface Reader {
  /** Which AI is connected, if there's one. */
  readonly connected: Kept | undefined;
  /** Keeps the key if the AI takes it. Otherwise it's why not. */
  connect(ai: AiId, key: string): Promise<AiProblem | undefined>;
  /** Another model of the connected AI. */
  choose(model: ModelId): void;
  /** Deletes the key here. At the AI it's still there. */
  disconnect(): Promise<void>;
  /** `photo` is a JPEG in base64. */
  read(photo: string, signal: AbortSignal): Promise<AiAnswer>;
  /** What the bag in the photo looks like. */
  look(photo: string, names: CoffeeNames, signal: AbortSignal): Promise<LookAnswer>;
  /** Photos of this coffee's bag on the web. */
  find(names: CoffeeNames, signal: AbortSignal): Promise<PhotosAnswer>;
}

export type PhotosAnswer =
  { readonly type: "photos"; readonly photos: PhotosOnWeb } | Extract<AiAnswer, { type: "problem" }>;

export type LookAnswer =
  | { readonly type: "look"; readonly look: BagLook }
  | { readonly type: "noBag" }
  | Extract<AiAnswer, { type: "problem" }>;

export function createReader(safe: KeySafe = createKeySafe(), ais: typeof AIS = AIS): Reader {
  const [connected, setConnected] = createSignal(safe.kept);
  async function ask(request: AiRequest, signal: AbortSignal): Promise<AiAnswer> {
    const key = await safe.open();
    const { kept } = safe;
    if (key === undefined || !kept) return { type: "problem", problem: "badKey" };
    return readWith(ais[kept.ai], modelOf(kept.ai, kept.model), key, request, signal);
  }
  return {
    get connected() {
      return connected();
    },
    async connect(ai, key) {
      const problem = await ais[ai].check(key);
      if (!problem) setConnected(await safe.keep(ai, key));
      return problem;
    },
    choose(model) {
      safe.choose(model);
      setConnected(safe.kept);
    },
    async disconnect() {
      await safe.clear();
      setConnected(undefined);
    },
    read: (photo, signal) =>
      ask({ question: questionFor(dateText(Date.now()), { withLook: false }), photo, web: "search" }, signal),
    async look(photo, names, signal) {
      const answer = await ask({ question: lookQuestionFor(names), photo, web: "none" }, signal);
      if (answer.type === "problem") return answer;
      const look = readLookAnswer(answer.text);
      return look ? { type: "look", look } : { type: "noBag" };
    },
    async find(names, signal) {
      // From the fastest way to the slowest: each is only for what the one before didn't find.
      const shops = await ask({ question: shopsQuestionFor(names), photo: undefined, web: "none" }, signal);
      if (shops.type === "problem") return shops;
      const own = await photosOfCoffee(readPlacesAnswer(shops.text, "shops"), names, signal);
      if (own) return { type: "photos", photos: own };
      const found = await ask({ question: pagesQuestionFor(names), photo: undefined, web: "findPage" }, signal);
      if (found.type === "problem") return found;
      const pages = readPlacesAnswer(found.text, "pages");
      const photos = await photosOnPages(pages, signal);
      if (photos) return { type: "photos", photos };
      const answer = await ask({ question: photosQuestionFor(names, pages), photo: undefined, web: "open" }, signal);
      return answer.type === "problem" ? answer : { type: "photos", photos: readPhotosAnswer(answer.text) };
    },
  };
}

/** There's one tablet, so every page has the same one. Tests give their own. */
export const ReaderContext = createContext<Reader>(createReader());
export const useReader = (): Reader => useContext(ReaderContext);

/** What went wrong, and what to do about it. */
export function problemText(problem: AiProblem, id: AiId): string {
  const { name, maker } = AIS[id];
  switch (problem) {
    case "badKey":
      return `${maker} doesn't take this key. If you just made it, wait a minute and try again.`;
    case "noCredit":
      return `There's no credit left at ${maker}.`;
    case "busy":
      return `${name} has too much to do, or you've reached its limit. Try again in a minute.`;
    case "noModel":
      return `${name} has no such model for this key. Choose another one.`;
    case "unreachable":
      return `${name} can't be reached. Is the tablet online?`;
    case "failed":
      return `${name} couldn't do it. Try again.`;
  }
}

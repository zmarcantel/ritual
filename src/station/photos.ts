import { createSignal, untrack } from "solid-js";
import type { Transport } from "../decaid/transport.ts";
import type { Added } from "./added.ts";
import { whyNot, type CommandResult } from "./command.ts";
import { createQuestion } from "./question.ts";

declare const isPhotoId: unique symbol;
export type PhotoId = string & { readonly [isPhotoId]: true };

/** Each as a data URL. The small one is for a list. */
export interface Photo {
  readonly large: string;
  readonly small: string;
}
export type PhotoSize = keyof Photo;

export type AddedPhoto =
  | Added<PhotoId>
  /** The very same picture, whatever its file is called. */
  | { readonly type: "alreadyHere"; readonly id: PhotoId };

/** Pictures for the screensaver: somebody's own photos, or some from elsewhere. */
export interface Photos {
  /** The first that was added first. `undefined` until Decaid has answered. */
  readonly all: readonly PhotoId[] | undefined;
  add(photo: Photo): Promise<AddedPhoto>;
  remove(id: PhotoId): Promise<CommandResult>;
  /** `undefined` without an answer. */
  read(id: PhotoId, size: PhotoSize): Promise<string | undefined>;
}

/**
 * Decaid keeps them in its own files, not in the skin's or the browser's. So they're still there after a restart and after an
 * update of either, and they're in Decaid's backups. They aren't with what else Ritual keeps, because that's read all at once.
 */
export type PhotosOf = "ritual-photos" | "ritual-paintings" | "ritual-linked";
/** Decaid takes no more than 1MB at a time. This leaves room for what's around it. */
export const MOST_CHARACTERS = 950_000;
/** Decaid has all of them in memory. */
export const MOST_PHOTOS = 40;

const keyOf = (id: PhotoId, size: PhotoSize) => `${id}.${size}`;
const LARGE = /^(.+)\.large$/;

export function createPhotos(
  transport: Transport,
  namespace: PhotosOf,
): Photos & { ask(): Promise<void>; forget(): void } {
  const [all, setAll] = createSignal<readonly PhotoId[] | undefined>(undefined, {
    equals: (a, b) => a?.join() === b?.join(),
  });
  const question = createQuestion(() => askPhotos(transport, namespace), setAll);
  const at = (id: PhotoId, size: PhotoSize) => ({ params: { namespace, key: keyOf(id, size) } });
  const keep = async (id: PhotoId, size: PhotoSize, picture: string) =>
    whyNot(await transport.request("POST /api/v1/store/{namespace}/{key}", { ...at(id, size), body: { picture } }));
  const drop = async (id: PhotoId, size: PhotoSize) =>
    whyNot(await transport.request("DELETE /api/v1/store/{namespace}/{key}", at(id, size)));

  /** The small ones that were read or added, to compare a new one with. */
  const seen = new Map<PhotoId, string>();
  async function read(id: PhotoId, size: PhotoSize): Promise<string | undefined> {
    const answer = await transport.request("GET /api/v1/store/{namespace}/{key}", at(id, size));
    const body: unknown = answer.type === "ok" ? answer.body : undefined;
    const picture = typeof body === "object" && body !== null && "picture" in body ? body.picture : undefined;
    // It goes into a page, so nothing but a picture will do.
    return typeof picture === "string" && picture.startsWith("data:image/") ? picture : undefined;
  }
  /** By the picture and not by its file's name: on a tablet, different photos can have the same one. */
  async function idOf(small: string): Promise<PhotoId | undefined> {
    for (const id of untrack(all) ?? []) {
      const known = seen.get(id) ?? (await read(id, "small"));
      if (known) seen.set(id, known);
    }
    return [...seen].find(([, known]) => known === small)?.[0];
  }

  return {
    get all() {
      return all();
    },
    ask: () => question.ask(),
    forget: () => question.giveUp(),
    async add({ large, small }) {
      const same = await idOf(small);
      if (same) return { type: "alreadyHere", id: same };
      const id = newPhotoId();
      // The large one is what counts, so it's the last to come and the first to go.
      const problem = (await keep(id, "small", small)) ?? (await keep(id, "large", large));
      if (problem && problem.type !== "done") {
        void drop(id, "small");
        return problem;
      }
      seen.set(id, small);
      await question.ask();
      return { type: "added", id };
    },
    async remove(id) {
      const problem = await drop(id, "large");
      if (problem) return problem;
      seen.delete(id);
      void drop(id, "small");
      await question.ask();
      return { type: "done" };
    },
    read,
  };
}

async function askPhotos(transport: Transport, namespace: PhotosOf): Promise<readonly PhotoId[] | undefined> {
  const answer = await transport.request("GET /api/v1/store/{namespace}", { params: { namespace } });
  const keys: unknown = answer.type === "ok" ? answer.body : undefined;
  if (!Array.isArray(keys)) return undefined;
  const ids = keys.flatMap((key: unknown) => (typeof key === "string" && LARGE.exec(key)?.[1]) || []);
  return ids.sort() as PhotoId[];
}

/** It begins with the time, so that they stay in the order that they were added. */
function newPhotoId(): PhotoId {
  const random = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
  return `${Date.now().toString(36).padStart(9, "0")}-${random.toString(36)}` as PhotoId;
}

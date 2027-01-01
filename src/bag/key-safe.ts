// Where the tablet keeps somebody's key for an AI. Never in Decaid, whose storage everybody on the network can read.
//
// The key is locked, and what unlocks it is in another place, so that a copy of either is worth nothing. Where the browser can, it makes that
// itself, and no code can ever read it, only use it. Not every browser can keep such a thing: then it's only as good as hiding it.

import nacl from "tweetnacl";
import { isAiId, modelOf, type AiId, type ModelId } from "./ais.ts";
import { toBytes, toText } from "./sealed.ts";

export type HowKept =
  /** The browser guards what unlocks it. */
  | "locked"
  /** Ritual could read what unlocks it, and so could anything that gets at all of the browser's files. */
  | "hidden"
  /** The browser keeps nothing, so it's gone when Ritual is closed. */
  | "forgotten";
export interface Kept {
  readonly ai: AiId;
  /** What reads a bag. It's no secret, but it goes when the key does. */
  readonly model: ModelId;
  readonly how: HowKept;
}

/** Where what unlocks it is: one thing, which can also be a `CryptoKey`. */
export interface Drawer {
  get(): Promise<unknown>;
  put(value: unknown): Promise<void>;
  clear(): Promise<void>;
}

export interface KeySafe {
  readonly kept: Kept | undefined;
  keep(ai: AiId, key: string): Promise<Kept>;
  /** Another model of the same AI. */
  choose(model: ModelId): void;
  /** `undefined` if it's gone, or can't be unlocked any more. */
  open(): Promise<string | undefined>;
  clear(): Promise<void>;
}

const NAME = "ritual.ai";
interface Locked extends Kept {
  readonly how: Exclude<HowKept, "forgotten">;
  readonly nonce: string;
  readonly text: string;
}

export function createKeySafe(drawer: Drawer = browserDrawer): KeySafe {
  let inMemory: { readonly ai: AiId; readonly model: ModelId; readonly key: string } | undefined;

  async function lock(ai: AiId, model: ModelId, key: string): Promise<Locked | undefined> {
    const plain = Uint8Array.from(new TextEncoder().encode(key));
    try {
      const unlocks = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
      await drawer.put(unlocks);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const text = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, unlocks, plain));
      return { ai, model, how: "locked", nonce: toText(iv), text: toText(text) };
    } catch {
      // There's none without HTTPS, or the browser can't keep it.
    }
    try {
      const unlocks = nacl.randomBytes(nacl.secretbox.keyLength);
      await drawer.put(unlocks);
      const nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
      return { ai, model, how: "hidden", nonce: toText(nonce), text: toText(nacl.secretbox(plain, nonce, unlocks)) };
    } catch {
      return undefined;
    }
  }

  return {
    get kept(): Kept | undefined {
      if (inMemory) return { ai: inMemory.ai, model: inMemory.model, how: "forgotten" };
      const locked = read();
      return locked && { ai: locked.ai, model: locked.model, how: locked.how };
    },
    async keep(ai, key) {
      const model = modelOf(ai, undefined).value;
      const locked = await lock(ai, model, key);
      inMemory = undefined;
      if (locked && write(locked)) return { ai, model, how: locked.how };
      inMemory = { ai, model, key };
      return { ai, model, how: "forgotten" };
    },
    choose(model) {
      if (inMemory) inMemory = { ...inMemory, model };
      const locked = read();
      if (locked) write({ ...locked, model });
    },
    async open() {
      if (inMemory) return inMemory.key;
      const locked = read();
      const [nonce, text] = [toBytes(locked?.nonce ?? ""), toBytes(locked?.text ?? "")];
      if (!locked || !nonce || !text) return undefined;
      try {
        const unlocks = await drawer.get();
        if (locked.how === "locked") {
          const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, unlocks as CryptoKey, text);
          return new TextDecoder().decode(plain);
        }
        const plain = nacl.secretbox.open(text, nonce, unlocks as Uint8Array);
        return plain ? new TextDecoder().decode(plain) : undefined;
      } catch {
        return undefined;
      }
    },
    async clear() {
      inMemory = undefined;
      try {
        localStorage.removeItem(NAME);
        await drawer.clear();
      } catch {
        // Without what was in the one, what's in the other opens nothing.
      }
    },
  };
}

function read(): Locked | undefined {
  try {
    const kept = JSON.parse(localStorage.getItem(NAME) ?? "null") as Partial<Record<keyof Locked, unknown>> | null;
    if (typeof kept !== "object" || kept === null) return undefined;
    const { ai, model, how, nonce, text } = kept;
    if (!isAiId(ai) || (how !== "locked" && how !== "hidden")) return undefined;
    return typeof nonce === "string" && typeof text === "string"
      ? { ai, model: modelOf(ai, model).value, how, nonce, text }
      : undefined;
  } catch {
    return undefined;
  }
}
function write(locked: Locked): boolean {
  try {
    localStorage.setItem(NAME, JSON.stringify(locked));
    return true;
  } catch {
    return false;
  }
}

const [DATABASE, STORE, ONLY] = ["ritual-ai", "unlocks", "it"];
/** Of the browser's storages, only IndexedDB can keep a key that can't be read. */
const browserDrawer: Drawer = {
  get: () => inStore("readonly", (store) => store.get(ONLY)),
  async put(value) {
    await inStore("readwrite", (store) => store.put(value, ONLY));
  },
  async clear() {
    await inStore("readwrite", (store) => store.clear());
  },
};

async function inStore(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest): Promise<unknown> {
  const opening = indexedDB.open(DATABASE, 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
  await finished(opening);
  const database = opening.result;
  try {
    const request = act(database.transaction(STORE, mode).objectStore(STORE));
    await finished(request);
    return request.result as unknown;
  } finally {
    database.close();
  }
}
const finished = (request: IDBRequest): Promise<void> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error("The browser's storage failed"));
  });

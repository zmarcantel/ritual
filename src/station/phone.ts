// What a phone tells the tablet. Decaid serves Ritual's page for phones on the same Wi-Fi, and its storage is where the two can leave
// something for each other. The tablet makes a place there, and only listens for as long as somebody waits.

import type { Transport } from "../decaid/transport.ts";
import { ASK_AGAIN_MS } from "./keep-asking.ts";

/** Apart from what Ritual remembers, because nothing in it lasts. */
const NAMESPACE = "ritual-phone";
/** A tablet that was switched off meanwhile couldn't clean up. */
const LEFT_BEHIND_MS = 86_400_000;

declare const isVisit: unique symbol;
/** One time that a phone is asked for something. It's in the QR code, so an older page can't answer for a newer one. */
export type VisitId = string & { readonly [isVisit]: true };
export const newVisit = (): VisitId =>
  Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  ) as VisitId;
export const visitIn = (text: string): VisitId | undefined =>
  /^[0-9a-f]{16}$/.test(text) ? (text as VisitId) : undefined;

/** The page is open there, or this is what somebody pasted in it. */
export type FromPhone = { readonly type: "opened" } | { readonly type: "answered"; readonly text: string };
/** What's kept. `at` is when the tablet began to wait, by its own clock. */
type Kept = ({ readonly type: "waiting" } | FromPhone) & { readonly at: number };

export interface Phone {
  /** Waits for it, until the function that it gives back is called. Each thing is told once. */
  listen(visit: VisitId, onHeard: (heard: FromPhone) => void): () => void;
}

export function createPhone(transport: Transport): Phone {
  return {
    listen(visit, onHeard) {
      const waiting: Kept = { type: "waiting", at: Date.now() };
      let hasPlace = false;
      let isOver = false;
      let last: Kept["type"] = "waiting";
      let timer: ReturnType<typeof setTimeout> | undefined;

      async function look(): Promise<void> {
        hasPlace ||= await keep(transport, visit, waiting);
        const all = hasPlace && !isOver ? await askAll(transport) : undefined;
        // Also if it was made a moment after that, or it would stay there.
        if (isOver) return void remove(transport, visit);
        const now = all?.get(visit);
        if (now && now.type !== "waiting" && now.type !== last) {
          last = now.type;
          onHeard(now);
        }
        for (const [other, { at }] of all ?? []) {
          if (at < waiting.at - LEFT_BEHIND_MS) void remove(transport, other);
        }
        // Whoever was told may have stopped listening.
        if (!isOver) timer = setTimeout(() => void look(), ASK_AGAIN_MS);
      }
      void look();

      return () => {
        isOver = true;
        clearTimeout(timer);
        void remove(transport, visit);
      };
    },
  };
}

/** `gone` is when no tablet waits for this any more. */
export type Told = "told" | "gone" | "unreachable";

/** For the phone. */
export async function tellTablet(transport: Transport, visit: VisitId, what: FromPhone): Promise<Told> {
  const all = await askAll(transport);
  if (!all) return "unreachable";
  const now = all.get(visit);
  if (!now) return "gone";
  // A phone opens the page again when somebody comes back to it, and the tablet may not have seen the answer yet.
  if (what.type === "opened" && now.type === "answered") return "told";
  return (await keep(transport, visit, { ...what, at: now.at })) ? "told" : "unreachable";
}

async function keep(transport: Transport, visit: VisitId, body: Kept): Promise<boolean> {
  const params = { namespace: NAMESPACE, key: visit };
  return (await transport.request("POST /api/v1/store/{namespace}/{key}", { params, body })).type === "ok";
}

const remove = (transport: Transport, visit: VisitId) =>
  transport.request("DELETE /api/v1/store/{namespace}/{key}", { params: { namespace: NAMESPACE, key: visit } });

/** All of them, because asking for one that's gone is an error in the browser's console. */
async function askAll(transport: Transport): Promise<ReadonlyMap<VisitId, Kept> | undefined> {
  const options = { params: { namespace: NAMESPACE }, query: { full: "1" } } as const;
  const answer = await transport.request("GET /api/v1/store/{namespace}", options);
  if (answer.type !== "ok") return undefined;
  const body: unknown = answer.body;
  if (typeof body !== "object" || body === null) return new Map();
  return new Map(
    Object.entries(body).flatMap(([key, value]) => {
      const [visit, kept] = [visitIn(key), toKept(value)];
      return visit && kept ? [[visit, kept] as const] : [];
    }),
  );
}

/** Anything on the network can write there. */
function toKept(value: unknown): Kept | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { type, at, text } = value as Partial<Record<string, unknown>>;
  if (typeof at !== "number") return undefined;
  if (type === "waiting" || type === "opened") return { type, at };
  return type === "answered" && typeof text === "string" ? { type, at, text } : undefined;
}

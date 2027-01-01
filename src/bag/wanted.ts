// What the code on the tablet asks a phone for. It's after the # of the address, so it isn't in the request for the page, and nobody who
// listens on the network sees it.

import { visitIn, type VisitId } from "../station/phone.ts";
import { isAiId, type AiId } from "./ais.ts";
import type { Asks } from "./question.ts";
import { publicKeyIn, type PublicKey } from "./sealed.ts";

export type Wanted =
  | { readonly type: "bag"; readonly visit: VisitId; readonly asks: Asks }
  | { readonly type: "key"; readonly visit: VisitId; readonly ai: AiId; readonly publicKey: PublicKey };

/** In the place of an AI. */
const ASKS = { details: undefined, both: "look", picture: "picture" } as const satisfies Record<
  Asks,
  string | undefined
>;
const asksIn = (part: string | undefined): Asks | undefined =>
  (Object.keys(ASKS) as Asks[]).find((asks) => ASKS[asks] === part);

export const hashOf = (wanted: Wanted): string =>
  wanted.type === "bag"
    ? [wanted.visit, ASKS[wanted.asks]].filter((part) => part !== undefined).join(".")
    : [wanted.visit, wanted.ai, wanted.publicKey].join(".");

export function wantedIn(hash: string): Wanted | undefined {
  const [first = "", ai, key, ...more] = hash.replace(/^#/, "").split(".");
  const visit = visitIn(first);
  if (!visit || more.length > 0) return undefined;
  const asks = key === undefined ? asksIn(ai) : undefined;
  if (asks) return { type: "bag", visit, asks };
  const publicKey = publicKeyIn(key ?? "");
  return isAiId(ai) && publicKey ? { type: "key", visit, ai, publicKey } : undefined;
}

// What the code on the tablet asks a phone for. It's after the # of the address, so it isn't in the request for the page, and nobody who
// listens on the network sees it.

import { visitIn, type VisitId } from "../station/phone.ts";
import { isAiId, type AiId } from "./ais.ts";
import { publicKeyIn, type PublicKey } from "./sealed.ts";

export type Wanted =
  | { readonly type: "bag"; readonly visit: VisitId; readonly withLook: boolean }
  | { readonly type: "key"; readonly visit: VisitId; readonly ai: AiId; readonly publicKey: PublicKey };

/** In the place of an AI, if the picture of the bag is wanted too. */
const LOOK = "look";

export const hashOf = (wanted: Wanted): string =>
  wanted.type === "bag"
    ? [wanted.visit, ...(wanted.withLook ? [LOOK] : [])].join(".")
    : [wanted.visit, wanted.ai, wanted.publicKey].join(".");

export function wantedIn(hash: string): Wanted | undefined {
  const [first = "", ai, key, ...more] = hash.replace(/^#/, "").split(".");
  const visit = visitIn(first);
  if (!visit || more.length > 0) return undefined;
  if (key === undefined && (ai === undefined || ai === LOOK)) return { type: "bag", visit, withLook: ai === LOOK };
  const publicKey = publicKeyIn(key ?? "");
  return isAiId(ai) && publicKey ? { type: "key", visit, ai, publicKey } : undefined;
}

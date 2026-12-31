// How a key gets from a phone to the tablet, over a network that anybody else may be on. The tablet makes a pair of keys for one time: the
// public half is in the QR code, and the other half never leaves its memory. The phone makes a pair of its own and throws it away, so not
// even the phone can open again what it sent.

import nacl from "tweetnacl";

declare const isPublic: unique symbol;
/** The half that's in the QR code. Whoever has it can only lock something. */
export type PublicKey = string & { readonly [isPublic]: true };

export interface Opener {
  readonly publicKey: PublicKey;
  /** `undefined` if it wasn't locked for this one, or somebody changed it. */
  open(sealed: string): string | undefined;
}

const { publicKeyLength: KEY, nonceLength: NONCE } = nacl.box;

export function createOpener(): Opener {
  const pair = nacl.box.keyPair();
  return {
    publicKey: toText(pair.publicKey) as PublicKey,
    open(sealed) {
      const bytes = toBytes(sealed);
      if (!bytes || bytes.length <= KEY + NONCE) return undefined;
      const [from, nonce, locked] = [bytes.slice(0, KEY), bytes.slice(KEY, KEY + NONCE), bytes.slice(KEY + NONCE)];
      const opened = nacl.box.open(locked, nonce, from, pair.secretKey);
      return opened ? new TextDecoder().decode(opened) : undefined;
    },
  };
}

export function seal(text: string, publicKey: PublicKey): string {
  const once = nacl.box.keyPair();
  const nonce = nacl.randomBytes(NONCE);
  const locked = nacl.box(Uint8Array.from(new TextEncoder().encode(text)), nonce, toBytes(publicKey)!, once.secretKey);
  return toText(Uint8Array.from([...once.publicKey, ...nonce, ...locked]));
}

export const publicKeyIn = (text: string): PublicKey | undefined =>
  toBytes(text)?.length === KEY ? (text as PublicKey) : undefined;

/** Base64 as it can be in an address. */
export const toText = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
export function toBytes(text: string): Uint8Array<ArrayBuffer> | undefined {
  try {
    return Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (letter) => letter.charCodeAt(0));
  } catch {
    return undefined;
  }
}
